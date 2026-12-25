// ═══════════ VOICE CALLS ═══════════
// You talk, this device turns it into words, she answers like in a chat and says it in her own voice.
// Everything said on a call is part of the chat, so she remembers it afterwards.
const CALL_RATE = 16000;

// Decides when you start and stop talking, from loudness alone. It learns how loud the room is.
class TalkDetector {
  constructor(rate, onStart, onDone) {
    Object.assign(this, { rate, onStart, onDone, noise: 0.004 });
    this.reset();
  }
  reset() { this.pieces = []; this.before = []; this.talking = false; this.loud = 0; this.quiet = 0; this.voiced = 0; }
  push(piece) {
    let sum = 0;
    for (const x of piece) sum += x * x;
    const level = Math.sqrt(sum / piece.length), seconds = piece.length / this.rate;
    const isLoud = level > Math.max(0.01, this.noise * 3);
    if (!isLoud) this.noise = this.noise * 0.95 + Math.min(level, 0.03) * 0.05;
    if (!this.talking) {
      // Half a second from before you got loud, so the first word isn't cut.
      this.before.push(piece);
      while (this.before.length * seconds > 0.5) this.before.shift();
      this.loud = isLoud ? this.loud + seconds : 0;
      if (this.loud < 0.08) return level;
      this.talking = true;
      this.pieces = this.before;
      this.before = [];
      this.voiced = this.loud;
      this.quiet = 0;
      this.onStart?.();
      return level;
    }
    this.pieces.push(piece);
    if (isLoud) { this.voiced += seconds; this.quiet = 0; } else this.quiet += seconds;
    if (this.quiet > 0.9 || this.pieces.length * seconds > 28) {
      const { pieces, voiced } = this;
      this.reset();
      // A cough or a door is not a sentence.
      this.onDone?.(voiced >= 0.2 ? pieces : null);
    }
    return level;
  }
}

function forEars(pieces, rate) {
  const all = new Float32Array(pieces.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of pieces) { all.set(p, at); at += p.length; }
  const step = rate / CALL_RATE, out = new Float32Array(Math.floor(all.length / step));
  for (let i = 0; i < out.length; i++) {
    const from = Math.floor(i * step), to = Math.max(from + 1, Math.floor((i + 1) * step));
    let sum = 0;
    for (let k = from; k < to; k++) sum += all[k];
    out[i] = sum / (to - from);
  }
  let peak = 0;
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  if (peak > 0.001) { const gain = Math.min(20, 0.8 / peak); for (let i = 0; i < out.length; i++) out[i] *= gain; }
  return out;
}

const voiceCall = {
  active: false, char: null, phase: '', run: 0, worker: null, jobs: new Map(), nextId: 0,

  el: id => document.getElementById(`call-${id}`),

  askEars(audio) {
    if (!this.worker) {
      this.worker = new Worker('/ear-worker.js', { type: 'module' });
      this.worker.onmessage = ({ data }) => {
        if (data.type === 'progress') { this.earPercent = data.percent; return; }
        const job = this.jobs.get(data.id);
        this.jobs.delete(data.id);
        if (data.type === 'done') { this.earsReady = true; job?.resolve(data.text); } else job?.reject(new Error(data.error));
      };
      this.worker.onerror = e => {
        this.jobs.forEach(job => job.reject(new Error(e.message || 'listening could not start')));
        this.jobs.clear();
        this.worker = null;
      };
    }
    return new Promise((resolve, reject) => {
      const id = ++this.nextId;
      this.jobs.set(id, { resolve, reject });
      this.worker.postMessage({ id, audio });
    });
  },

  set(phase, note) {
    this.phase = phase;
    document.getElementById('call').dataset.phase = phase;
    this.el('status').textContent = note ?? { calling: 'Calling…', listening: this.mic ? (this.muted ? 'Your mic is off' : 'Listening…') : 'Type to talk to her', hearing: 'Listening…', thinking: '…', speaking: 'Tap her picture to interrupt' }[phase] ?? '';
  },

  async start(char) {
    if (this.active || !char || char.readOnly) return;
    const voice = characterVoice.settings();
    if (!state.settings.callsAgreed) {
      const size = (voice.engine === 'ai' && !voice.agreed ? 263 : 0) + 65;
      if (!confirm(`Call ${char.name}?\n\nThe first call downloads about ${size} MB, once, so use Wi-Fi. After that calls are free and unlimited, and your voice never leaves this device.`)) return;
      state.settings.callsAgreed = true;
      if (voice.engine === 'ai') voice.agreed = true;
      saveState();
      syncVoiceSettings();
    }
    const run = ++this.run;
    Object.assign(this, { active: true, char, muted: false, mic: null, startedAt: 0, nudges: 0, earPercent: 0 });
    characterVoice.stop();
    characterVoice.unlock();
    this.el('name').textContent = char.name;
    this.el('picture').style.backgroundImage = char.image ? `url("${char.image}")` : '';
    this.el('picture').textContent = char.image ? '' : char.name.charAt(0);
    this.el('hers').textContent = this.el('yours').textContent = '';
    this.el('time').textContent = '';
    this.el('type').hidden = true;
    this.el('mute').classList.remove('on');
    document.getElementById('call').hidden = false;
    this.set('calling');
    this.ring(true);
    this.clock = setInterval(() => this.tick(), 500);
    navigator.wakeLock?.request('screen').then(l => { if (this.run === run && this.active) this.wake = l; else l.release(); }).catch(() => {});

    if (voice.engine === 'ai' && !characterVoice.loaded) {
      localStorage.setItem('polybuzz-voice-loading', '1');
      characterVoice.ask('Hi.', voiceFor(char)).catch(() => localStorage.removeItem('polybuzz-voice-loading'));
    }
    // Her voice, her hello, the microphone and the listening AI get ready while it rings.
    askForReply(char.id, { call: true, pickup: true });
    const mic = await this.openMic(run);
    if (run !== this.run) return;
    if (mic) this.askEars(null).catch(err => { if (run === this.run) this.noEars(err); });
    else this.el('type').hidden = false;
  },

  async openMic(run) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      const ctx = characterVoice.ctx;
      if (run !== this.run) { stream.getTracks().forEach(t => t.stop()); return null; }
      if (!this.worklet) { await ctx.audioWorklet.addModule('/mic-worklet.js'); this.worklet = true; }
      if (run !== this.run) { stream.getTracks().forEach(t => t.stop()); return null; }
      const source = ctx.createMediaStreamSource(stream), node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 1 });
      this.detector = new TalkDetector(ctx.sampleRate, () => { if (this.phase === 'listening') this.set('hearing'); }, pieces => this.heardYou(pieces));
      node.port.onmessage = ({ data }) => {
        // She can't hear herself: the mic counts only while it's your turn.
        if (this.muted || !['listening', 'hearing', 'thinking'].includes(this.phase)) { this.detector.reset(); return; }
        const level = this.detector.push(data);
        document.getElementById('call').style.setProperty('--level', Math.min(1, level * 8).toFixed(2));
      };
      source.connect(node);
      this.mic = { stream, source, node };
      return this.mic;
    } catch (err) {
      console.warn('Microphone:', err.name, err.message);
      if (run === this.run) showToast(err.name === 'NotAllowedError' ? 'No microphone access. Allow it for PolyBuzz in your browser or phone settings, or type instead.' : 'No microphone found, so type instead. She still talks to you.');
      return null;
    }
  },

  noEars(err) {
    console.warn('Listening failed:', err.message);
    this.closeMic();
    this.el('type').hidden = false;
    showToast("This device can't listen right now, so type instead. She still talks to you.");
    if (this.phase !== 'speaking' && this.phase !== 'calling') this.set('listening');
  },

  async heardYou(pieces) {
    const run = this.run;
    if (!pieces) { if (this.phase === 'hearing') this.set('listening'); return; }
    const wasThinking = this.phase === 'thinking';
    this.set('thinking');
    try {
      const text = (await this.askEars(forEars(pieces, characterVoice.ctx.sampleRate))).trim();
      if (run !== this.run) return;
      if (!/[\p{L}\p{N}]/u.test(text)) { if (!wasThinking && this.phase === 'thinking') this.set('listening'); return; }
      this.say(text);
    } catch (err) { if (run === this.run) this.noEars(err); }
  },

  // Your words go into the chat like a message you typed.
  say(text) {
    const id = this.char.id;
    characterVoice.onQuiet = null;
    characterVoice.stop();
    cancelReply(id);
    (state.chats[id] = state.chats[id] || []).push({ role: 'user', content: text, ts: Date.now(), call: true });
    this.nudges = 0;
    this.el('yours').textContent = text;
    this.set('thinking');
    askForReply(id, { call: true });
  },

  // Her answer has arrived (called by replies.js).
  answer(text) {
    this.ring(false);
    if (!this.startedAt) this.startedAt = Date.now();
    this.el('hers').textContent = text;
    this.el('yours').textContent = '';
    const run = this.run;
    this.set('speaking', characterVoice.loaded || characterVoice.settings().engine === 'device' ? undefined : 'Getting her voice ready…');
    characterVoice.say(this.char, text);
    characterVoice.onQuiet = () => { if (run === this.run && this.active) this.yourTurn(); };
  },

  yourTurn() {
    characterVoice.onQuiet = null;
    this.detector?.reset();
    this.quietSince = Date.now();
    this.set('listening');
  },

  tick() {
    // The first call downloads her voice (263 MB) and the listening AI (65 MB).
    const voice = characterVoice.settings().engine !== 'ai' || characterVoice.loaded ? 100 : characterVoice.percent || 0;
    const ready = Math.round((voice * 263 + (this.earsReady || !this.mic ? 100 : this.earPercent) * 65) / 328);
    const loading = ready < 98 && (this.earPercent || characterVoice.percent) ? `Getting ready… ${ready}% (only the first time)` : undefined;
    if (this.phase === 'calling') this.set('calling', loading);
    // Nothing left to say and nobody told us: it's your turn anyway.
    if (this.phase === 'speaking' && !characterVoice.text) return this.yourTurn();
    if (this.phase === 'speaking' && characterVoice.sources.length) this.set('speaking');
    else if (this.phase === 'speaking' && loading) this.set('speaking', loading);
    if (this.startedAt) { const s = Math.floor((Date.now() - this.startedAt) / 1000); this.el('time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
    // Silence on the line: she says something, twice at most.
    if (this.phase === 'listening' && this.mic && !this.muted && this.nudges < 2 && Date.now() - this.quietSince > 25000) {
      this.nudges++;
      this.set('thinking');
      askForReply(this.char.id, { call: true, nudge: true });
    }
  },

  interrupt() { if (this.phase === 'speaking') characterVoice.stop(); },

  mute() {
    if (!this.mic) return;
    this.muted = !this.muted;
    this.mic.stream.getTracks().forEach(t => { t.enabled = !this.muted; });
    this.el('mute').classList.toggle('on', this.muted);
    this.quietSince = Date.now();
    if (['listening', 'hearing'].includes(this.phase)) this.set('listening');
  },

  closeMic() {
    this.mic?.stream.getTracks().forEach(t => t.stop());
    this.mic?.source.disconnect();
    if (this.mic) this.mic.node.port.onmessage = null;
    this.mic = null;
  },

  end() {
    if (!this.active) return;
    this.run++;
    this.active = false;
    clearInterval(this.clock);
    this.ring(false);
    characterVoice.onQuiet = null;
    characterVoice.stop();
    this.closeMic();
    this.wake?.release().catch(() => {});
    this.wake = null;
    const id = this.char.id;
    // Hanging up before she answered your last words: she still answers in the chat. A hello or nudge is dropped.
    const p = state.pending[id];
    if (p?.call) { if (p.pickup || p.nudge) cancelReply(id); else askForReply(id); }
    saveState();
    document.getElementById('call').hidden = true;
    if (onChat(id)) redrawChat(id);
    updateMessagesPage();
  },

  // A soft ring tone, made on the spot.
  ring(on) {
    clearInterval(this.ringer);
    if (!on) return;
    const ctx = characterVoice.ctx;
    const once = () => {
      if (!ctx || ctx.state !== 'running') return;
      const gain = ctx.createGain(), t = ctx.currentTime;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.05, t + 0.05);
      gain.gain.setValueAtTime(0.05, t + 1);
      gain.gain.linearRampToValueAtTime(0, t + 1.1);
      gain.connect(ctx.destination);
      for (const f of [440, 480]) { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(gain); o.start(t); o.stop(t + 1.2); }
    };
    once();
    this.ringer = setInterval(once, 3000);
  },
};

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('chat-call-btn')?.addEventListener('click', () => voiceCall.start(state.currentCharacter));
  voiceCall.el('end').addEventListener('click', () => voiceCall.end());
  voiceCall.el('mute').addEventListener('click', () => voiceCall.mute());
  voiceCall.el('picture').addEventListener('click', () => voiceCall.interrupt());
  voiceCall.el('keys').addEventListener('click', () => { const box = voiceCall.el('type'); box.hidden = !box.hidden; if (!box.hidden) voiceCall.el('input').focus(); });
  voiceCall.el('type').addEventListener('submit', e => {
    e.preventDefault();
    const input = voiceCall.el('input'), text = input.value.trim();
    if (!text || voiceCall.phase === 'calling') return;
    input.value = '';
    voiceCall.say(text);
  });
  window.addEventListener('pagehide', () => voiceCall.end());
});
