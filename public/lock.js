// ═══════════ PIN LOCK (off until you set a code) ═══════════
// A screen lock: it keeps people who pick up your phone out of your chats. Only a scrambled form of the code is saved.
// <html class="locked"> hides everything except #lock; a small script in the page head sets it before anything is drawn.
const LOCK_KEY = 'polybuzz-lock';
const hideNames = () => !!localStorage.getItem(LOCK_KEY);

const appLock = {
  typed: '', first: '', mode: 'unlock', done: null, hiddenAt: 0, busy: false,
  saved() { try { return JSON.parse(localStorage.getItem(LOCK_KEY)); } catch { return null; } },
  write(v) { localStorage.setItem(LOCK_KEY, JSON.stringify(v)); },

  async scramble(code, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(salt), iterations: 200000 }, key, 256);
    return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
  },

  // mode: 'unlock', 'new' (type a new code twice) or 'check' (type the current code before changing something).
  open(mode, done) {
    Object.assign(this, { mode, done, typed: '', first: '', busy: false });
    document.documentElement.classList.add('locked');
    document.getElementById('app').inert = true;
    document.getElementById('lock-cancel').hidden = mode === 'unlock';
    document.getElementById('lock-forgot').hidden = mode === 'new';
    this.say({ unlock: 'Enter your code', check: 'Enter your current code', new: 'Choose a 4-digit code' }[mode]);
    this.draw();
    if (mode !== 'new') this.waitIfBlocked();
  },
  close(ok) {
    clearInterval(this.timer);
    document.documentElement.classList.remove('locked');
    document.getElementById('app').inert = false;
    const done = this.done;
    this.done = null;
    if (ok) done?.();
  },
  say(text, bad = false) {
    const el = document.getElementById('lock-text');
    el.textContent = text;
    el.classList.toggle('bad', bad);
  },
  draw() { document.querySelectorAll('#lock-dots i').forEach((dot, i) => dot.classList.toggle('on', i < this.typed.length)); },

  waitIfBlocked() {
    clearInterval(this.timer);
    const left = () => Math.ceil(((this.saved()?.until || 0) - Date.now()) / 1000);
    if (left() <= 0) return false;
    const tick = () => { if (left() > 0) this.say(`Too many tries. Wait ${left()} seconds.`, true); else { clearInterval(this.timer); this.say('Enter your code'); } };
    tick();
    this.timer = setInterval(tick, 500);
    return true;
  },

  async press(key) {
    if (this.busy) return;
    if (key === 'back') { this.typed = this.typed.slice(0, -1); return this.draw(); }
    if (this.mode !== 'new' && (this.saved()?.until || 0) > Date.now()) return;
    this.typed += key;
    this.draw();
    if (this.typed.length < 4) return;
    this.busy = true;
    const code = this.typed;
    try {
      await new Promise(r => setTimeout(r, 120));
      if (this.mode === 'new') {
        if (!this.first) { this.first = code; this.say('Type it once more'); }
        else if (this.first !== code) { this.first = ''; this.say("That wasn't the same. Choose a 4-digit code", true); }
        else {
          const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)));
          this.write({ salt, hash: await this.scramble(code, salt), after: this.saved()?.after ?? 60, fails: 0, until: 0 });
          this.close(true);
        }
      } else {
        const lock = this.saved();
        if (!lock || await this.scramble(code, lock.salt) === lock.hash) {
          if (lock) this.write({ ...lock, fails: 0, until: 0 });
          this.close(true);
        } else {
          const fails = (lock.fails || 0) + 1;
          this.write({ ...lock, fails, until: fails >= 5 ? Date.now() + Math.min(30 * 2 ** (fails - 5), 900) * 1000 : 0 });
          this.say('Wrong code', true);
          this.waitIfBlocked();
        }
      }
    } finally {
      this.typed = '';
      this.busy = false;
      this.draw();
    }
  },

  // Like a phone: without the code the only way in is to start over.
  async forgot() {
    if (!confirm("There's no way to get the code back.\n\nYou can start over, but that deletes every chat, photo and character on this device. Only your chat code or a backup you saved can bring them back.\n\nGo on?")) return;
    if (prompt('Type DELETE to erase everything on this device and remove the code.')?.trim().toUpperCase() !== 'DELETE') return;
    appLock.wiped = true;
    vault.off = true;
    vault.waiting.clear();
    herTexts.away = true;
    herTexts.cancel();
    await safe.leave();
    await notifications.turn(false).catch(() => {});
    vault.waiting.clear();
    await vault.run('readwrite', store => store.clear()).catch(() => {});
    await photoStore.run('readwrite', store => store.clear()).catch(() => {});
    for (const key of Object.keys(localStorage)) if (key.startsWith('polybuzz-')) localStorage.removeItem(key);
    localStorage.setItem(SAFE_LEFT, '1');
    location.reload();
  },

  sync() {
    const lock = this.saved();
    safe.remember();
    document.getElementById('lock-set').textContent = lock ? 'Change code' : 'Set a code';
    document.getElementById('lock-off').hidden = !lock;
    document.getElementById('lock-after-row').hidden = !lock;
    if (lock) document.getElementById('lock-after').value = String(lock.after ?? 60);
  },
};

// Leaving covers the chats at once (also in the app switcher). Back within your chosen time, no code is needed.
document.addEventListener('visibilitychange', () => {
  const lock = appLock.saved();
  if (!lock || appLock.done || voiceCall.active) return;
  if (document.hidden) {
    if (!document.documentElement.classList.contains('locked')) { appLock.hiddenAt = Date.now(); document.documentElement.classList.add('locked'); }
  } else if (appLock.hiddenAt) {
    const away = (Date.now() - appLock.hiddenAt) / 1000;
    appLock.hiddenAt = 0;
    if (away < (lock.after ?? 60)) document.documentElement.classList.remove('locked');
    else { characterVoice.stop(); appLock.open('unlock'); }
  }
});

document.addEventListener('DOMContentLoaded', () => {
  if (appLock.saved()) appLock.open('unlock');
  appLock.sync();
  document.getElementById('lock-pad').addEventListener('click', e => { const key = e.target.closest('button')?.dataset.key; if (key) appLock.press(key); });
  document.addEventListener('keydown', e => {
    if (!document.documentElement.classList.contains('locked')) return;
    if (/^\d$/.test(e.key)) appLock.press(e.key);
    else if (e.key === 'Backspace') appLock.press('back');
    else if (e.key === 'Escape' && appLock.mode !== 'unlock') appLock.close(false);
  });
  document.getElementById('lock-cancel').addEventListener('click', () => appLock.close(false));
  document.getElementById('lock-forgot').addEventListener('click', () => appLock.forgot());
  document.getElementById('lock-set').addEventListener('click', () => {
    if (!crypto.subtle) { showToast('The lock needs the https:// site or the PC app.'); return; }
    const choose = () => appLock.open('new', () => { appLock.sync(); showToast('PolyBuzz is locked with your code now. Remember it: it can\'t be recovered.'); });
    if (appLock.saved()) appLock.open('check', () => setTimeout(choose)); else choose();
  });
  document.getElementById('lock-off').addEventListener('click', () => appLock.open('check', () => { localStorage.removeItem(LOCK_KEY); appLock.sync(); showToast('The lock is off.'); }));
  document.getElementById('lock-after').addEventListener('change', e => { const lock = appLock.saved(); if (lock) appLock.write({ ...lock, after: Number(e.target.value) }); });
});
