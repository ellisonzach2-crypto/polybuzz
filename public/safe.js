// ═══════════ A SAFE COPY OF YOUR CHATS ═══════════
// Phones clear websites, and every address and Home Screen icon has its own storage. So a locked copy of your chats is
// kept online, and it comes back by itself. Your chat code is the key: everything is encrypted here with it before it is
// sent. The same code on another device shows the same chats there.
const MAIN_SITE = 'https://polybuzz-6m9p.onrender.com';
const OLD_SITE = 'https://polybuzz.onrender.com';
const SAFE_KEY = 'polybuzz-safe'; // { rev, sent, at }: which online copy this device has seen last
const SAFE_LEFT = 'polybuzz-safe-left'; // set after "start over": nothing comes back by itself then

const safe = {
  letters: '23456789ABCDEFGHJKMNPQRSTUVWXYZ', // nothing that looks like something else
  // The PC app and the older address use the main site's copy, so all of them share one.
  base: [OLD_SITE, 'http://localhost:3000', 'http://127.0.0.1:3000'].includes(location.origin) ? MAIN_SITE : '',
  ready: false, busy: null, timer: 0, firstChange: 0, failed: 0, tooBig: false, looks: 0, keys: null, icon: '', checkedAt: 0,

  info() { try { return JSON.parse(localStorage.getItem(SAFE_KEY)) || {}; } catch { return {}; } },
  write(v) { try { localStorage.setItem(SAFE_KEY, JSON.stringify(v)); } catch {} },
  clean: text => String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, ''),
  okCode(code) { return code.length === 16 && [...code].every(c => this.letters.includes(c)); },
  show: code => code.match(/.{4}/g).join('-'),
  get on() { return !state.settings.safeOff && !!window.crypto?.subtle; },

  newCode() {
    let code = '';
    while (code.length < 16) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 248 && code.length < 16) code += this.letters[b % 31];
    return code;
  },

  async secrets(code) {
    if (this.keys?.code === code) return this.keys;
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('polybuzz-safe'), iterations: 100000 }, base, 384));
    return this.keys = {
      code,
      id: Array.from(bits.slice(0, 16), b => b.toString(16).padStart(2, '0')).join(''),
      key: await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']),
    };
  },

  through: (bytes, stream) => new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer().then(b => new Uint8Array(b)),
  async pack(text, key) {
    let bytes = new TextEncoder().encode(text), zipped = 0;
    if (window.CompressionStream) { bytes = await this.through(bytes, new CompressionStream('gzip')); zipped = 1; }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return new Blob([new Uint8Array([zipped]), iv, await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)]);
  },
  async unpack(buffer, key) {
    const all = new Uint8Array(buffer);
    let bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(1, 13) }, key, all.slice(13)));
    if (all[0]) bytes = await this.through(bytes, new DecompressionStream('gzip'));
    return JSON.parse(new TextDecoder().decode(bytes));
  },

  // ---- how this device finds its chats again after its storage was cleared
  // A cookie from the server survives that. It holds the chat code and the screen lock, and the server also puts it into
  // the address of the Home Screen icon (after the #, which is never sent), so a new icon opens with the same chats.
  cookie: (method, kept) => fetch('/api/safe-code', { method, headers: { 'Content-Type': 'application/json' }, body: kept ? JSON.stringify({ kept }) : undefined, signal: AbortSignal.timeout(10000) })
    .then(r => { if (!r.ok) throw new Error(`server error ${r.status}`); return r.json(); }),
  remember() {
    if (!this.ready || !this.on || !state.safeCode) return;
    const lock = appLock.saved();
    const kept = state.safeCode + (lock ? '.' + btoa(JSON.stringify([lock.salt, lock.hash, lock.after ?? 60])).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '') : '');
    this.cookie('POST', kept).catch(() => {});
  },
  async recall() {
    if (localStorage.getItem(SAFE_LEFT)) return;
    const [code, lock] = (this.icon || (await this.cookie('GET')).kept || '').split('.');
    if (!this.okCode(code) || state.safeCode) return;
    if (lock && !appLock.saved()) {
      // The lock comes back first, so clearing the browser is no way around it.
      try {
        const [salt, hash, after] = JSON.parse(atob(lock.replace(/-/g, '+').replace(/_/g, '/')));
        if (/^[0-9a-f]{64}$/.test(hash) && Array.isArray(salt)) { appLock.write({ salt, hash, after, fails: 0, until: 0 }); appLock.sync(); appLock.open('unlock'); }
      } catch {}
    }
    this.use(code);
  },
  use(code) {
    state.safeCode = code;
    this.write({});
    try { localStorage.removeItem(SAFE_LEFT); } catch {}
    saveState();
    this.remember();
  },

  worthKeeping: () => Object.values(state.chats).some(talked) || state.customCharacters.length > 0 || Object.keys(state.groupChats).length > 0 || state.past.length > 0,

  payload(small) {
    const byId = (a, b) => (a.id < b.id ? -1 : 1);
    return {
      app: 'polybuzz-safe', version: 1,
      chats: Object.fromEntries(Object.entries(state.chats).filter(([, list]) => talked(list))),
      groupChats: state.groupChats, noted: state.noted,
      memories: Object.fromEntries(Object.keys(state.memories).map(k => [k, notesOf(k).sort().join('\n')]).filter(([, text]) => text)),
      favorites: [...state.favorites].sort(), me: state.me || {},
      customCharacters: state.customCharacters.map(c => (small && /^data:/.test(c.image || '') ? { ...c, image: '' } : c)).sort(byId),
      past: small ? [] : [...state.past].sort(byId), gone: state.gone,
    };
  },
  // Always the same for the same content, whatever order it is stored in.
  print(data) {
    const sorted = v => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v);
    const text = JSON.stringify(sorted(data));
    return `${text.length}-${fingerprint(text)}`;
  },

  // ---- keeping both sides the same
  async start() {
    const [, kind, value] = /^#(join|k)=([\w.-]+)$/.exec(location.hash) || [];
    if (kind) history.replaceState(history.state, '', location.pathname + location.search);
    if (kind === 'k') this.icon = value;
    this.ready = true;
    this.draw();
    this.remember();
    if (kind === 'join') await this.join(value);
    await this.sync();
  },

  async fetch(code, have = '') {
    const { id, key } = await this.secrets(code);
    const ask = query => fetch(`${this.base}/api/safe/${id}${query}`, { cache: 'no-store', signal: AbortSignal.timeout(75000) });
    const res = await ask(have ? `?have=${have}` : '');
    if (res.status === 204) return { same: true };
    if (res.status === 404 && (await res.json().catch(() => ({}))).gone) return { none: true };
    if (!res.ok) throw new Error(`server error ${res.status}`);
    const data = await this.unpack(await res.arrayBuffer(), key);
    // Two copies that were made separately: both are taken in.
    const more = res.headers.get('X-More') ? await ask('?more=1').then(r => (r.ok ? r.arrayBuffer() : null)).then(b => b && this.unpack(b, key)) : null;
    return { rev: res.headers.get('X-Rev') || '', data, more };
  },
  take({ rev, data, more }) {
    const result = unite(data, { sync: true });
    if (more) { const extra = unite(more, { sync: true }); result.chats += extra.chats; result.characters += extra.characters; result.changed ||= extra.changed; }
    this.write({ rev, sent: more ? '' : this.print(data), at: Date.now() });
    return result;
  },

  sync() {
    if (!this.busy) this.busy = this.doSync().finally(() => { this.busy = null; });
    return this.busy;
  },
  async doSync() {
    clearTimeout(this.timer);
    this.timer = this.firstChange = 0;
    if (!this.ready || !this.on || appLock.wiped) return;
    const empty = !this.worthKeeping();
    try {
      if (!state.safeCode) await this.recall(); // Without a clear answer no new code is made, or the old one would be lost.
      if (!state.safeCode) {
        if (!this.worthKeeping()) return this.draw();
        this.use(this.newCode());
      }
      const code = state.safeCode;
      for (let round = 0; round < 4; round++) {
        const found = await this.fetch(code, this.info().rev);
        if (state.safeCode !== code || !this.on || appLock.wiped) return;
        this.checkedAt = Date.now();
        if (found.none) this.write({});
        if (found.data) {
          const { chats, changed } = this.take(found);
          if (changed) { saveState(); saveCustomCharacters(); await showLoadedChats(); }
          if (empty && chats) showToast(`Your chats are back: ${chats}. You'll find them under Messages.`);
        }
        const mine = this.info(), data = this.payload(), print = this.print(data);
        if (mine.sent === print) { this.write({ ...mine, at: Date.now() }); break; }
        if (!mine.rev && !this.worthKeeping()) {
          // Right after an update of the site the copy can take a minute to be there again.
          if (this.looks++ < 5) this.timer = setTimeout(() => this.sync(), 30000);
          break;
        }
        const { id, key } = await this.secrets(code);
        let box = await this.pack(JSON.stringify(data), key);
        if (box.size > 9e6) box = await this.pack(JSON.stringify(this.payload(true)), key);
        this.tooBig = box.size > 9.5e6;
        if (this.tooBig) break;
        const res = await fetch(`${this.base}/api/safe/${id}?base=${mine.rev || ''}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: box, keepalive: document.hidden && box.size < 60000, signal: AbortSignal.timeout(75000) });
        if (res.status === 409) continue; // Another device was faster: its changes are taken in first.
        if (!res.ok) throw new Error(`server error ${res.status}`);
        if (state.safeCode === code) this.write({ rev: (await res.json()).rev, sent: print, at: Date.now() });
        break;
      }
      this.failed = 0;
    } catch (err) {
      this.failed++;
      console.warn('Safe copy not updated yet:', err?.message);
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.sync(), Math.min(20000 * this.failed, 300000));
    }
    this.draw();
  },

  // After a change: a few seconds of quiet first, but never longer than a minute.
  later() {
    if (!this.ready || !this.on || appLock.wiped) return;
    const now = Date.now();
    this.firstChange = this.firstChange || now;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.sync(), Math.max(0, Math.min(8000, this.firstChange + 60000 - now)));
  },

  // ---- Settings
  say(text) { document.getElementById('safe-note').textContent = text; },
  async join(typed) {
    const code = this.clean(typed);
    if (!window.crypto?.subtle) { this.say('This needs the https:// site or the PC app.'); return; }
    if (!this.okCode(code)) { this.say('A chat code has 16 letters and numbers. You find it here in Settings in the PolyBuzz that has your chats.'); return; }
    if (code === state.safeCode && this.on) { this.say('That is the code of this PolyBuzz. Type the one from the other one.'); return; }
    const button = document.getElementById('safe-get');
    button.disabled = true;
    this.say('Getting your chats…');
    try {
      await this.busy;
      const found = await this.fetch(code);
      if (!found.data) { this.say('Nothing found for that code. Check it, and open the other PolyBuzz once so its chats are sent.'); return; }
      state.settings.safeOff = false;
      this.use(code);
      const { chats, characters } = this.take(found);
      saveState();
      saveCustomCharacters();
      await showLoadedChats();
      document.getElementById('safe-typed').value = '';
      this.say(chats || characters ? `Done: ${chats} chat${chats === 1 ? '' : 's'}${characters ? ` and ${characters} character${characters === 1 ? '' : 's'} you made` : ''} added. You'll find them under Messages.` : 'Done. Everything from there was already here.');
      showToast(chats ? `${chats} chat${chats === 1 ? '' : 's'} added. You'll find them under Messages.` : 'Both have the same chats now.');
      this.sync();
    } catch (err) {
      console.warn('Getting chats:', err);
      this.say(navigator.onLine === false ? "You're offline. Try again when you're back." : "That didn't work. Nothing was lost, so just try again in a minute.");
    } finally { button.disabled = false; this.draw(); }
  },

  async turn(on) {
    state.settings.safeOff = !on;
    saveState();
    this.draw();
    if (on) { await this.sync(); return; }
    // Off removes the online copy, too. The chats stay on this device.
    clearTimeout(this.timer);
    await this.busy;
    const code = state.safeCode;
    state.safeCode = '';
    try { localStorage.removeItem(SAFE_KEY); } catch {}
    saveState();
    await Promise.allSettled([this.cookie('DELETE'), code && this.secrets(code).then(({ id }) => fetch(`${this.base}/api/safe/${id}`, { method: 'DELETE', signal: AbortSignal.timeout(20000) }))]);
    this.draw();
  },
  // "Start over" on the lock screen: this device forgets the code, the online copy waits for whoever knows it.
  async leave() {
    clearTimeout(this.timer);
    await this.cookie('DELETE').catch(() => {});
  },

  draw() {
    const code = this.on && state.safeCode, { at } = this.info();
    document.getElementById('safe-toggle').checked = !state.settings.safeOff;
    document.getElementById('safe-code-box').hidden = !code;
    if (code) document.getElementById('safe-code').textContent = this.show(code);
    document.getElementById('safe-status').textContent = !window.crypto?.subtle ? 'This needs the https:// site or the PC app.'
      : state.settings.safeOff ? 'Off. Your chats are only on this device.'
      : this.tooBig ? 'Your chats are too big for the online copy. Save a backup below now and then.'
      : this.failed ? "Your chats are saved on this device. The online copy follows as soon as there's a connection."
      : !code ? 'Starts by itself with your first message.'
      : at ? `✓ Everything is saved, last at ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : 'Saving…';
    document.getElementById('safe-old-site').hidden = location.origin !== OLD_SITE || !code;
    if (code) document.getElementById('safe-to-main').href = `${MAIN_SITE}/#join=${code}`;
  },
  open() {
    navigateTo('settings');
    // The page itself appears after a short fade.
    setTimeout(() => document.getElementById('safe-section').scrollIntoView(), 220);
  },

  // On an iPhone: a private tab forgets everything, and a Home Screen icon is never cleared.
  async tip() {
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (!apple || navigator.standalone || matchMedia('(display-mode: standalone)').matches) return;
    const el = document.getElementById('keep-tip');
    const secret = navigator.storage?.getDirectory ? await navigator.storage.getDirectory().then(() => false, () => true) : false;
    el.textContent = secret ? 'This looks like a private tab. It forgets your chats when you close it, so open PolyBuzz in a normal tab.' : 'Best on iPhone: tap Share, then Add to Home Screen, and open PolyBuzz from there. Your chats come along.';
    el.hidden = false;
  },
};

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('safe-form').addEventListener('submit', e => { e.preventDefault(); safe.join(document.getElementById('safe-typed').value); });
  document.getElementById('safe-toggle').addEventListener('change', e => safe.turn(e.target.checked));
  document.getElementById('safe-copy').addEventListener('click', () => navigator.clipboard?.writeText(safe.show(state.safeCode)).then(() => showToast('Code copied.'), () => {}));
  document.getElementById('messages-move').addEventListener('click', () => safe.open());
  safe.tip();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (safe.timer) safe.sync(); } else if (Date.now() - safe.checkedAt > 20000) safe.sync();
});
window.addEventListener('online', () => safe.sync());
