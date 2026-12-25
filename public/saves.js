// ═══════════ SAVING YOUR CHATS AND CHARACTERS ═══════════
// Everything is saved in this browser, twice: in localStorage (instant, about 5 MB) and in IndexedDB (much more room).
// If the first one is full, damaged or gone, the app starts from the second one.
const SAVES = ['polybuzz-state', 'polybuzz-custom'];
const vault = {
  db: null,
  off: false,
  waiting: new Map(),
  timer: 0,
  open() {
    return this.db = this.db || new Promise((resolve, reject) => {
      const req = indexedDB.open('polybuzz-vault', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('saves');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { this.db = null; reject(req.error); };
    });
  },
  async run(mode, action) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('saves', mode);
      const req = action(tx.objectStore('saves'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  },
  get(key) { return this.run('readonly', store => store.get(key)); },
  // Small pauses in between, because every message is saved.
  later(key, text) {
    if (this.off) return;
    this.waiting.set(key, text);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 500);
  },
  flush() {
    clearTimeout(this.timer);
    for (const [key, text] of this.waiting) this.run('readwrite', store => store.put(text, key)).catch(err => console.warn('Second copy not saved:', err?.message));
    this.waiting.clear();
  },
};

const recovered = new Map();
const readable = text => { try { return !!text && !!JSON.parse(text); } catch { return false; } };
const savedText = key => localStorage.getItem(key) ?? recovered.get(key) ?? null;

// Runs before the app loads its data. Takes no time when the first copy is fine.
async function recoverSaves() {
  const missing = SAVES.filter(key => !readable(localStorage.getItem(key)));
  if (!missing.length) return;
  const read = Promise.all(missing.map(async key => {
    const text = await vault.get(key);
    if (!readable(text)) return;
    try { localStorage.setItem(key, text); } catch { localStorage.removeItem(key); recovered.set(key, text); }
  }));
  // Without a clear answer the second copy is left alone, so an empty start can never overwrite it.
  const slow = new Promise((_, reject) => setTimeout(() => reject(new Error('too slow')), 4000));
  await Promise.race([read, slow]).catch(err => { vault.off = true; console.warn('Second copy not readable:', err?.message); });
}

const saveCount = {};
function keepSave(key, text, onFail) {
  const n = saveCount[key] = (saveCount[key] || 0) + 1;
  try {
    localStorage.setItem(key, text);
    vault.later(key, text);
  } catch {
    // The first storage is full: the second one takes over. The outdated first copy goes only once that worked.
    vault.waiting.delete(key);
    vault.run('readwrite', store => store.put(text, key)).then(() => {
      recovered.set(key, text);
      if (saveCount[key] === n) localStorage.removeItem(key);
    }).catch(() => onFail?.());
  }
}

// Asks the browser not to clear PolyBuzz when the device runs low on space.
let askedToKeep = false;
function askToKeepSaves() {
  if (askedToKeep) return;
  askedToKeep = true;
  navigator.storage?.persist?.().catch(() => {});
}

// ---- open in two tabs: the newest save counts in both, instead of the last tab wiping the other's messages
function syncFromOtherTab() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('polybuzz-state')); } catch {}
  if (!saved?.savedAt || saved.savedAt <= (state.savedAt || 0)) return;
  loadState();
  loadCustomCharacters();
  findOldCharacters().then(updateMessagesPage);
  updateBadge();
  if (!document.querySelector('#chat-messages .editing')) {
    if (state.currentPage === 'chat' && state.currentCharacter) renderMessages(true);
    if (state.currentPage === 'group-chat') renderGroupMessages();
  }
}
window.addEventListener('storage', e => { if (e.key === 'polybuzz-state' && e.newValue) syncFromOtherTab(); });

// ---- back to where you were, with what you were typing
const place = {
  read(key) { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } },
  write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} },
  remember(page) {
    const id = page === 'chat' ? state.currentCharacter?.id : page === 'group-chat' ? state.currentGroupChat : null;
    this.write('polybuzz-place', { page, id });
  },
  reopen() {
    const { page, id } = this.read('polybuzz-place');
    if (page === 'chat' && state.chats[id]?.length && getAllCharacters().some(c => c.id === id)) openChat(id);
    else if (page === 'group-chat' && state.groupChats[id]) openGroupChat(id);
  },
  draft(key, text) {
    const all = this.read('polybuzz-drafts');
    if (text.trim()) all[key] = text; else delete all[key];
    this.write('polybuzz-drafts', all);
  },
  putDraft(input, key) {
    input.value = this.read('polybuzz-drafts')[key] || '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  },
};

document.addEventListener('visibilitychange', () => { if (document.hidden) vault.flush(); else syncFromOtherTab(); });
window.addEventListener('pagehide', () => vault.flush());
window.addEventListener('pageshow', e => { if (e.persisted) syncFromOtherTab(); });
