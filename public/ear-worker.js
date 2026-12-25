// Understands what you say on a call (Moonshine, MIT license). Runs on this device: your voice is never sent anywhere.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

const MODEL = 'onnx-community/moonshine-base-ONNX';
let ready = null;
env.allowLocalModels = false;

function load() {
  const files = {};
  let shown = -1;
  return ready = ready || pipeline('automatic-speech-recognition', MODEL, {
    device: 'wasm', dtype: 'q8',
    progress_callback: p => {
      if (p.status !== 'progress' || !p.total) return;
      files[p.file] = p.loaded;
      const percent = Math.min(99, Math.floor(Object.values(files).reduce((a, b) => a + b, 0) / 6.5e5));
      if (percent > shown) postMessage({ type: 'progress', percent: shown = percent });
    }
  }).catch(err => { ready = null; throw err; });
}

let line = Promise.resolve();
onmessage = ({ data }) => {
  line = line.then(async () => {
    try {
      const hear = await load();
      // Longer than the clip can hold means it got stuck repeating itself.
      const text = data.audio ? (await hear(data.audio, { max_new_tokens: Math.max(12, Math.ceil(data.audio.length / 16000 * 7)) })).text : '';
      postMessage({ type: 'done', id: data.id, text });
    } catch (err) {
      postMessage({ type: 'error', id: data.id, error: String(err?.message || err) });
    }
  });
};
