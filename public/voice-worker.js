// The voice AI (Supertonic 2, OpenRAIL-M license). Runs on this device's processor: free, unlimited, and nothing leaves it.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

const MODEL = 'onnx-community/Supertonic-TTS-2-ONNX';
const VOICES = `https://huggingface.co/${MODEL}/resolve/main/voices/`;
const styles = new Map();
let ready = null;
env.allowLocalModels = false;

// Five stock women's voices. Mixing their style numbers gives a new voice.
function stock(name) {
  if (!styles.has(name)) styles.set(name, (async () => {
    const url = `${VOICES}${name}.bin`;
    const cache = await caches.open('voice-ai').catch(() => null);
    let r = await cache?.match(url);
    if (!r) {
      r = await fetch(url);
      if (!r.ok) throw new Error(`voice ${name}: HTTP ${r.status}`);
      await cache?.put(url, r.clone()).catch(() => {});
    }
    return new Float32Array(await r.arrayBuffer());
  })().catch(err => { styles.delete(name); throw err; }));
  return styles.get(name);
}

function load() {
  const files = {};
  let shown = -1;
  return ready = ready || pipeline('text-to-speech', MODEL, {
    device: 'wasm', dtype: 'fp32',
    progress_callback: p => {
      if (p.status !== 'progress' || !p.total) return;
      files[p.file] = p.loaded;
      const percent = Math.min(99, Math.floor(Object.values(files).reduce((a, b) => a + b, 0) / 2.632e6));
      if (percent > shown) postMessage({ type: 'progress', percent: shown = percent });
    }
  }).catch(err => { ready = null; throw err; });
}

async function speak({ text, mix, speed, steps }) {
  const [tts, ...tables] = await Promise.all([load(), ...mix.map(([name]) => stock(name))]);
  const total = mix.reduce((sum, [, w]) => sum + w, 0);
  const style = new Float32Array(tables[0].length);
  tables.forEach((t, n) => { const w = mix[n][1] / total; for (let i = 0; i < style.length; i++) style[i] += t[i] * w; });
  const out = await tts(`<en>${text.replace(/[<>]/g, ' ')}</en>`, { speaker_embeddings: style, num_inference_steps: steps, speed });
  return { audio: Float32Array.from(out.audio), rate: out.sampling_rate };
}

let line = Promise.resolve();
onmessage = ({ data }) => {
  line = line.then(async () => {
    try {
      const { audio, rate } = await speak(data);
      postMessage({ type: 'audio', id: data.id, audio, rate }, [audio.buffer]);
    } catch (err) {
      postMessage({ type: 'error', id: data.id, error: String(err?.message || err) });
    }
  });
};
