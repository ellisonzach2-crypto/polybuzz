// Every character's own voice. Uses shared helpers from app.js.
const hashOf = text => { let h = 2166136261; for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

// The five stock voices: F1 calm and low, F2 bright and playful, F3 clear, F4 crisp and confident, F5 soft and gentle.
// Every character gets her own blend of them, plus her own pace and pitch, so no two sound the same.
const VOICE_TONES = [
  [/shy|gentle|caring|sweet|softheart|pure|submissive|loyal|innocent/i, { F5: 0.6, F1: 0.25, F2: 0.15 }, 0.95],
  [/dominant|cold|elegant|manipulative|office|strict|royal|mafia|spy|villain/i, { F1: 0.45, F4: 0.4, F3: 0.15 }, 0.94],
  [/seductive|naughty|flirtatious|mature|milf/i, { F1: 0.45, F5: 0.3, F4: 0.25 }, 0.93],
  [/energetic|funny|tomboy|cute|clumsy|easy angered|tsundere|popular|competitive/i, { F2: 0.4, F4: 0.4, F3: 0.2 }, 1.04],
];
// Hand-picked for the characters whose way of talking is a big part of them: [blend, pace, pitch].
const VOICE_CASTING = {
  'new-harley-quinn': [{ F2: 0.6, F4: 0.4 }, 1.13, 1.02],
  'new-french-maid-colette': [{ F5: 0.5, F2: 0.5 }, 0.95, 1],
  'new-hot-teacher-ms-rivera': [{ F4: 0.6, F5: 0.4 }, 0.97, 0.99],
  'new-stepmom-natasha': [{ F1: 0.8, F3: 0.2 }, 0.88, 0.94],
  'new-cowgirl-daisy': [{ F5: 0.6, F4: 0.4 }, 0.88, 1.01],
  'new-dark-empress-morrigan': [{ F1: 0.75, F4: 0.25 }, 0.85, 0.92],
  'new-vampire-empress-cordelia': [{ F1: 0.6, F5: 0.4 }, 0.86, 0.95],
  'pb-ceduna-park-fc-JNsQF': [{ F4: 0.7, F3: 0.3 }, 1.06, 0.97],
  'new-medusa': [{ F1: 0.65, F4: 0.35 }, 0.92, 0.94],
  'new-irene-adler': [{ F3: 0.55, F1: 0.45 }, 0.95, 0.98],
  'new-queen-of-hearts': [{ F4: 0.55, F3: 0.45 }, 1.05, 0.96],
  'new-scarlet-red': [{ F1: 0.55, F4: 0.45 }, 0.97, 0.96],
  'new-roxy-vale': [{ F4: 0.8, F2: 0.2 }, 1.08, 0.99],
  'new-dr-hex': [{ F3: 0.45, F2: 0.55 }, 1.12, 0.97],
  'new-captain-reyes': [{ F1: 0.5, F3: 0.5 }, 0.98, 0.95],
  'new-trixie-lark': [{ F2: 0.5, F3: 0.5 }, 1.05, 1],
};

function voiceFor(char) {
  const cast = VOICE_CASTING[char.id];
  if (cast) return { mix: Object.entries(cast[0]), speed: cast[1], pitch: cast[2] };
  const id = char.id || char.name;
  const rnd = salt => (hashOf(salt + id) >>> 8) % 10000 / 10000;
  const tags = (char.tags || []).join(' ');
  const tone = VOICE_TONES.find(([re]) => re.test(tags)) || VOICE_TONES.find(([re]) => re.test(char.description || '')) || VOICE_TONES[hashOf(id) % VOICE_TONES.length];
  const raw = ['F1', 'F2', 'F3', 'F4', 'F5'].map(v => [v, ((tone[1][v] || 0.06) * (0.25 + 1.75 * rnd(v))) ** 1.5]);
  const sum = raw.reduce((a, [, w]) => a + w, 0);
  const mix = raw.map(([v, w]) => [v, Math.round(w / sum * 100) / 100]).filter(([, w]) => w >= 0.04);
  const age = Number((`${char.look || ''} ${char.description || ''}`.match(/(\d{2})[- ]year/) || [])[1]) || 27;
  // Older women sound a little lower, and everyone gets her own small offset. Never a childlike pitch.
  const pitch = Math.min(1.03, Math.max(0.91, 1.02 - (age - 21) * 0.0035 + (rnd('pitch') - 0.5) * 0.05));
  return { mix, speed: tone[2] + (rnd('pace') - 0.5) * 0.1, pitch };
}

// Only what she says out loud: *actions* are left out, unless there is nothing else.
function spokenText(text) {
  const clean = t => t.replace(/[*_~`#>]/g, ' ').replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, ' ').replace(/https?:\S+/g, ' ')
    .replace(/[\u201c\u201d"]/g, ' ').replace(/\s*[\u2013\u2014]\s*/g, ', ').replace(/\s+/g, ' ').replace(/ ([,.!?])/g, '$1').trim();
  const said = clean(text.replace(/\*[^*]*\*/g, ' \n ').replace(/\n+/g, ' '));
  return /[\p{L}\p{N}]/u.test(said) ? said : clean(text);
}

// Short pieces: the first one plays while the next is being made.
function voicePieces(text) {
  const pieces = [];
  for (const s of text.match(/[^.!?\u2026]+[.!?\u2026]*["')\]]*\s*/g) || [text]) {
    const last = pieces.length - 1;
    if (last >= 0 && pieces[last].length + s.length < (last === 0 ? 60 : 180)) pieces[last] += s; else pieces.push(s);
  }
  return pieces.flatMap(p => p.length > 320 ? p.match(/.{1,300}(?:\s|$)/g) || [p] : [p]).map(p => p.trim()).filter(p => /[\p{L}\p{N}]/u.test(p));
}

const characterVoice = {
  worker: null, jobs: new Map(), nextId: 0, run: 0, text: '', label: '', ctx: null, sources: [], loaded: false,

  settings() { return state.settings.voice = state.settings.voice || { engine: 'ai', auto: false, agreed: false }; },

  // Phones only allow sound that starts from a tap, so this is called on every tap that may lead to speech.
  unlock() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = this.ctx || new Ctx();
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  },

  show(text, label) {
    this.text = text;
    this.label = label;
    document.querySelectorAll('[data-act="say"]').forEach(btn => { btn.textContent = this.labelFor(this.textOf(btn)); });
  },
  textOf(btn) {
    if (btn.dataset.gi) return state.groupChats[state.currentGroupChat]?.messages[btn.dataset.gi]?.content || '';
    const i = btn.closest('.chat-bubble')?.dataset.i;
    return state.chats[state.currentCharacter?.id]?.[i]?.content || '';
  },
  labelFor(text) { return this.text && text === this.text ? this.label : '▶ Listen'; },

  stop() {
    this.run++;
    this.sources.forEach(s => { try { s.stop(); } catch {} });
    this.sources = [];
    window.speechSynthesis?.cancel();
    this.show('', '');
    // Tells a call that she's done talking.
    const quiet = this.onQuiet;
    this.onQuiet = null;
    quiet?.();
  },

  toggle(char, text) {
    this.unlock();
    if (!char || !text) return;
    if (this.text === text) return this.stop();
    return this.say(char, text);
  },

  auto(char, text) { if (this.settings().auto && !document.hidden && !document.documentElement.classList.contains('locked')) this.say(char, text, true); },

  ask(piece, voice) {
    if (!this.worker) {
      this.worker = new Worker('/voice-worker.js', { type: 'module' });
      this.worker.onmessage = ({ data }) => {
        if (data.type === 'progress') { this.percent = data.percent; if (!this.loaded && this.text) this.show(this.text, `Loading voice ${data.percent}%`); return; }
        const job = this.jobs.get(data.id);
        this.jobs.delete(data.id);
        if (data.type === 'audio') { this.loaded = true; localStorage.removeItem('polybuzz-voice-loading'); job?.resolve(data); } else job?.reject(new Error(data.error));
      };
      this.worker.onerror = e => {
        this.jobs.forEach(job => job.reject(new Error(e.message || 'the voice could not start')));
        this.jobs.clear();
        this.worker = null;
      };
    }
    return new Promise((resolve, reject) => {
      const id = ++this.nextId;
      this.jobs.set(id, { resolve, reject });
      this.worker.postMessage({ id, text: piece, mix: voice.mix, speed: 1.05 * voice.speed / voice.pitch, steps: isMobileDevice() ? 5 : 8 });
    });
  },

  async say(char, text, automatic = false) {
    this.stop();
    const run = this.run;
    const voice = voiceFor(char);
    const pieces = voicePieces(spokenText(text));
    if (!pieces.length) return;
    const settings = this.settings();
    if (settings.engine === 'ai' && !settings.agreed) {
      // Automatic reading never starts a big download by itself.
      if (automatic) return;
      if (confirm('Download the human voices? About 263 MB, once, so use Wi-Fi. After that they are free and unlimited on this device.\n\nCancel uses the simple voice your device already has.')) settings.agreed = true;
      else settings.engine = 'device';
      saveState();
      syncVoiceSettings();
    }
    if (settings.engine === 'device') return this.deviceSay(pieces.join(' '), voice, text, run);
    this.show(text, this.loaded ? 'Getting ready…' : 'Loading voice…');
    // If the page dies while loading (a phone out of memory), the next start switches to the simple voice.
    if (!this.loaded) localStorage.setItem('polybuzz-voice-loading', '1');
    try {
      this.unlock();
      let playAt = 0;
      let next = this.ask(pieces[0], voice);
      for (let i = 0; i < pieces.length; i++) {
        const { audio, rate } = await next;
        if (run !== this.run) return;
        if (i + 1 < pieces.length) { next = this.ask(pieces[i + 1], voice); next.catch(() => {}); }
        const buffer = this.ctx.createBuffer(1, audio.length, rate);
        buffer.copyToChannel(audio, 0);
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = voice.pitch;
        source.connect(this.ctx.destination);
        playAt = Math.max(playAt, this.ctx.currentTime + 0.05);
        source.start(playAt);
        playAt += buffer.duration / voice.pitch;
        this.sources.push(source);
        if (i === 0) this.show(text, '■ Stop');
        if (i === pieces.length - 1) source.onended = () => { if (run === this.run) this.stop(); };
      }
    } catch (err) {
      localStorage.removeItem('polybuzz-voice-loading');
      if (run !== this.run) return;
      console.warn('Voice failed:', err);
      showToast("The human voice couldn't load here, so this is your device's own voice.");
      this.deviceSay(pieces.join(' '), voice, text, run);
    }
  },

  // The simple voice built into the phone or PC.
  deviceSay(words, voice, text, run) {
    const synth = window.speechSynthesis;
    if (!synth) { this.stop(); showToast('This device has no voice.'); return; }
    const english = synth.getVoices().filter(v => /^en/i.test(v.lang));
    const women = english.filter(v => /female|samantha|zira|jenny|aria|ava|allison|susan|karen|moira|tessa|serena|kate|fiona|victoria|michelle|sonia|libby|hazel|google (us|uk english female)/i.test(v.name));
    const list = women.length ? women : english;
    const u = new SpeechSynthesisUtterance(words);
    if (list.length) u.voice = list[hashOf(JSON.stringify(voice.mix)) % list.length];
    u.lang = u.voice?.lang || 'en-US';
    u.rate = voice.speed;
    u.pitch = Math.min(1.1, 1 + (voice.pitch - 0.98) * 2);
    u.onend = u.onerror = () => { if (run === this.run) this.stop(); };
    this.show(text, '■ Stop');
    synth.speak(u);
  }
};

function syncVoiceSettings() {
  const { engine, auto } = characterVoice.settings();
  document.querySelectorAll('.voice-btn').forEach(b => b.classList.toggle('active', b.dataset.voice === engine));
  const box = document.getElementById('voice-auto');
  if (box) box.checked = auto;
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.voice-btn').forEach(b => b.addEventListener('click', () => {
    characterVoice.stop();
    characterVoice.settings().engine = b.dataset.voice;
    saveState();
    syncVoiceSettings();
  }));
  document.getElementById('voice-auto')?.addEventListener('change', e => {
    characterVoice.unlock();
    characterVoice.settings().auto = e.target.checked;
    saveState();
    if (e.target.checked && characterVoice.settings().engine === 'ai' && !characterVoice.settings().agreed) showToast('Tap Listen under any message once to get the human voices.');
  });
  if (localStorage.getItem('polybuzz-voice-loading')) {
    localStorage.removeItem('polybuzz-voice-loading');
    characterVoice.settings().engine = 'device';
    saveState();
    showToast("The human voices were too heavy for this device, so she uses the simple voice now. You can change it in Settings.");
  }
  // Closing or leaving the app while it loads is not a crash.
  window.addEventListener('pagehide', () => localStorage.removeItem('polybuzz-voice-loading'));
  document.getElementById('send-btn')?.addEventListener('click', () => characterVoice.unlock());
  document.getElementById('chat-input')?.addEventListener('keydown', () => characterVoice.unlock());
  document.addEventListener('visibilitychange', () => { if (document.hidden) { localStorage.removeItem('polybuzz-voice-loading'); if (!voiceCall.active) characterVoice.stop(); } });
  syncVoiceSettings();
});
