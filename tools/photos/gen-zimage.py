"""Generate character photos with Z-Image-Turbo (Apache-2.0, very photorealistic) on a 12 GB GPU.

Usage: python tools/photos/gen-zimage.py tools/photos/manifest.json public/portraits [LIMIT] [WIDTHxHEIGHT]
To redo a photo, delete its file in public/portraits and run again.
Skips files that already exist. Prompts are encoded first (text encoder on the GPU), then the
text encoder is dropped and the 6B transformer runs with fp8 weight storage so it fits in VRAM.
The first run saves those fp8 weights (6 GB instead of 25), so every later start is much quicker.
GAMES_FIRST=1: stops with code 75 when something else needs the graphics card (see run-photos.js).
"""
import gc
import json
import os
import sys
import time

# Model cache: HF_HOME if set, otherwise a "models" folder next to the project (keep it off a full C: drive).
os.environ.setdefault("HF_HOME", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "models"))

import glob
import re
import struct
import subprocess

import torch
from accelerate import init_empty_weights
from accelerate.utils import set_module_tensor_to_device
from diffusers import AutoencoderKL, ZImagePipeline, ZImageTransformer2DModel
from diffusers.hooks.layerwise_casting import _GO_LC_SUPPORTED_PYTORCH_LAYERS, DEFAULT_SKIP_MODULES_PATTERN
from PIL import Image
from playing import playing
from transformers import Qwen3Model

manifest_path, out_dir = sys.argv[1], sys.argv[2]
limit = int(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3] != "0" else None
W, H = (int(x) for x in (sys.argv[4] if len(sys.argv) > 4 else "768x1024").split("x"))
os.makedirs(out_dir, exist_ok=True)
manifest = json.load(open(manifest_path, encoding="utf-8"))
todo = [m for m in manifest if not os.path.exists(os.path.join(out_dir, m["file"]))]
if limit:
    todo = todo[:limit]
print(f"{len(todo)} to generate ({len(manifest)} in manifest) at {W}x{H}", flush=True)
if not todo:
    print("ALL_DONE", flush=True)
    sys.exit(0)

# Low-RAM loading: this PC has little free RAM, so every component goes straight to the GPU.
snaps = sorted(glob.glob(os.path.join(os.environ["HF_HOME"], "hub", "models--Tongyi-MAI--Z-Image-Turbo", "snapshots", "*")))
if not snaps:
    from huggingface_hub import snapshot_download  # first run: downloads about 33 GB

    snapshot_download("Tongyi-MAI/Z-Image-Turbo", allow_patterns=["*.json", "*.txt", "*.safetensors", "tokenizer/*", "scheduler/*"])
    snaps = sorted(glob.glob(os.path.join(os.environ["HF_HOME"], "hub", "models--Tongyi-MAI--Z-Image-Turbo", "snapshots", "*")))
root = snaps[-1]

# 1) Encode every prompt while only the text encoder (Qwen3-4B, 8 GB) is on the GPU.
t0 = time.time()
te = Qwen3Model.from_pretrained(root, subfolder="text_encoder", dtype=torch.bfloat16, device_map="cuda")
pipe = ZImagePipeline.from_pretrained(root, transformer=None, vae=None, text_encoder=te, torch_dtype=torch.bfloat16)
pipe.set_progress_bar_config(disable=True)
embeds = []
with torch.inference_mode():
    for i in range(0, len(todo), 8):
        batch = [m["prompt"] for m in todo[i : i + 8]]
        e, _ = pipe.encode_prompt(batch, device=torch.device("cuda"), do_classifier_free_guidance=False)
        embeds.extend(x.to("cpu") for x in e)
pipe.register_modules(text_encoder=None)
del te
gc.collect()
torch.cuda.empty_cache()
print(f"encoded {len(embeds)} prompts in {time.time() - t0:.0f}s", flush=True)

# 2) Transformer (6B): stream weights tensor by tensor to the GPU, linear weights stored as fp8.
cfg = ZImageTransformer2DModel.load_config(root, subfolder="transformer")
with init_empty_weights():
    tr = ZImageTransformer2DModel.from_config(cfg)
skip = tuple(DEFAULT_SKIP_MODULES_PATTERN) + tuple(tr._keep_in_fp32_modules or ()) + tuple(tr._skip_layerwise_casting_patterns or ())
fp32 = tuple(tr._keep_in_fp32_modules or ())
fp8_names = set()
for name, mod in tr.named_modules():
    if isinstance(mod, _GO_LC_SUPPORTED_PYTORCH_LAYERS) and not any(re.search(p, name) for p in skip):
        fp8_names.update(f"{name}.{pn}" for pn, _ in mod.named_parameters(recurse=False))
def read_safetensors(path):
    """Yield tensors one at a time with plain reads (memory-mapping 10 GB files fails when RAM is short)."""
    kinds = {"F32": torch.float32, "BF16": torch.bfloat16, "F16": torch.float16, "F8_E4M3": torch.float8_e4m3fn}
    with open(path, "rb") as fh:
        n = struct.unpack("<Q", fh.read(8))[0]
        header = json.loads(fh.read(n))
        for k, v in header.items():
            if k == "__metadata__":
                continue
            a, b = v["data_offsets"]
            fh.seek(8 + n + a)
            yield k, torch.frombuffer(bytearray(fh.read(b - a)), dtype=kinds[v["dtype"]]).reshape(v["shape"])


def save_small(path, tensors):
    names = {torch.float32: "F32", torch.bfloat16: "BF16", torch.float8_e4m3fn: "F8_E4M3"}
    header, at = {}, 0
    for k, t in tensors.items():
        size = t.numel() * t.element_size()
        header[k] = {"dtype": names[t.dtype], "shape": list(t.shape), "data_offsets": [at, at + size]}
        at += size
    head = json.dumps(header).encode()
    head += b" " * (-len(head) % 8)
    with open(path + ".part", "wb") as fh:
        fh.write(struct.pack("<Q", len(head)) + head)
        for t in tensors.values():
            fh.write(t.contiguous().reshape(-1).view(torch.uint8).cpu().numpy().tobytes())
    os.replace(path + ".part", path)


small = os.path.join(os.environ["HF_HOME"], "z-image-turbo-fp8.safetensors")
have_small = os.path.exists(small)
for f in [small] if have_small else sorted(glob.glob(os.path.join(root, "transformer", "*.safetensors"))):
    for k, t in read_safetensors(f):
        dt = t.dtype if have_small else torch.float8_e4m3fn if k in fp8_names else torch.float32 if any(p in k for p in fp32) else torch.bfloat16
        set_module_tensor_to_device(tr, k, "cuda", value=t, dtype=dt)
left = [n for n, p in tr.named_parameters() if p.device.type == "meta"]
assert not left, f"weights missing: {left[:5]}"
if not have_small:
    try:
        save_small(small, tr.state_dict())
    except OSError as err:  # a full disk only means the next start is slow again
        print("could not save the small copy:", err, flush=True)
tr.to("cuda")
tr.enable_layerwise_casting(storage_dtype=torch.float8_e4m3fn, compute_dtype=torch.bfloat16)
tr.eval()
vae = AutoencoderKL.from_pretrained(root, subfolder="vae", torch_dtype=torch.bfloat16).to("cuda")
pipe.register_modules(transformer=tr, vae=vae)
print(f"VRAM after load: {torch.cuda.memory_allocated() / 1e9:.1f} GB after {time.time() - t0:.0f}s", flush=True)


def someone_else_needs_it():
    """Our own work is paused here, so whatever load is left belongs to a game."""
    torch.cuda.synchronize()
    loads = []
    for _ in range(2):
        time.sleep(1.2)
        out = subprocess.run(["nvidia-smi", "--query-gpu=utilization.gpu", "--format=csv,noheader,nounits"], capture_output=True, text=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).stdout
        loads.append(int(out.split()[0]) if out.split() else 0)
    return min(loads) >= 40


games_first = os.environ.get("GAMES_FIRST") == "1"

t0 = time.time()
for i, (m, e) in enumerate(zip(todo, embeds), 1):
    if games_first and (playing() or (i % 5 == 0 and someone_else_needs_it())):
        print("PAUSED: something else needs the graphics card", flush=True)
        sys.exit(75)
    gen = torch.Generator("cuda").manual_seed(m["seed"] % (2**32))
    with torch.inference_mode():
        img = pipe(
            prompt_embeds=[e.to("cuda")],
            height=H,
            width=W,
            num_inference_steps=9,
            guidance_scale=0.0,
            generator=gen,
        ).images[0]
    img.resize((600, 800), Image.LANCZOS).save(os.path.join(out_dir, m["file"]), "WEBP", quality=84, method=6)
    if i % 10 == 0 or i == len(todo) or i <= 2:
        rate = (time.time() - t0) / i
        print(f"{i}/{len(todo)} done, {rate:.2f}s/img, eta {rate * (len(todo) - i) / 60:.1f} min", flush=True)
print("ALL_DONE", flush=True)
