// ═══════════ SAVING YOUR CHATS AND CHARACTERS ═══════════
// Everything is saved in this browser, twice: in localStorage (instant, about 5 MB) and in IndexedDB (much more room).
// If the first one is full, damaged or gone, the app starts from the second one.
const SAVES = ['polybuzz-state', 'polybuzz-custom'];
const vault = {
  db: null,
  off: false,
  hold: true, // nothing is written here until its older content was read and merged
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
    if (this.hold || this.off) return;
    for (const [key, text] of this.waiting) this.run('readwrite', store => store.put(text, key)).catch(err => console.warn('Second copy not saved:', err?.message));
    this.waiting.clear();
  },
};

const recovered = new Map();
const readable = text => { try { return !!text && !!JSON.parse(text); } catch { return false; } };
const savedText = key => localStorage.getItem(key) ?? recovered.get(key) ?? null;

const inTime = (promise, ms, why) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(why)), ms))]);

// Runs before the app loads its data. Takes no time when the first copy is fine.
async function recoverSaves() {
  vault.read = Promise.all(SAVES.map(key => vault.get(key)));
  vault.read.catch(() => {});
  const missing = SAVES.filter(key => !readable(localStorage.getItem(key)));
  if (!missing.length) return;
  const read = vault.read.then(texts => {
    for (const key of missing) {
      const text = texts[SAVES.indexOf(key)];
      if (!readable(text)) continue;
      try { localStorage.setItem(key, text); } catch { localStorage.removeItem(key); recovered.set(key, text); }
    }
  });
  // A slow phone isn't waited for forever. What comes later is added by compareCopies.
  await inTime(read, 5000, 'too slow').catch(err => console.warn('Second copy not readable yet:', err?.message));
}

// Every start: whatever only the second copy has comes back. Until that is done, the second copy is never overwritten.
async function compareCopies() {
  for (let tries = 0; tries < 8; tries++) {
    try {
      const [main, made] = (await inTime(vault.read, 10000, 'too slow')).map(text => { try { return JSON.parse(text); } catch { return null; } });
      if (main && !state.savedAt) for (const part of ['settings', 'me', 'chatMode', 'safeCode']) if (main[part]) state[part] = main[part];
      const { changed } = unite({ ...(main || {}), customCharacters: made }, { sync: true, older: (main?.savedAt || 0) <= (state.savedAt || 0) });
      vault.hold = false;
      if (changed) { saveState(); saveCustomCharacters(); await showLoadedChats(); }
      vault.flush();
      return;
    } catch (err) {
      console.warn('Second copy not readable:', err?.message);
      await new Promise(resolve => setTimeout(resolve, 3000));
      vault.db = null;
      vault.read = Promise.all(SAVES.map(key => vault.get(key)));
      vault.read.catch(() => {});
    }
  }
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
    (async () => {
      for (let i = 0; vault.hold; i++) { if (i > 120) throw new Error('second copy not ready'); await new Promise(resolve => setTimeout(resolve, 250)); }
      if (saveCount[key] !== n) return;
      await vault.run('readwrite', store => store.put(text, key));
      recovered.set(key, text);
      if (saveCount[key] === n) localStorage.removeItem(key);
    })().catch(() => onFail?.());
  }
}

// Asks the browser not to clear PolyBuzz when the device runs low on space.
let askedToKeep = false;
function askToKeepSaves() {
  if (askedToKeep) return;
  askedToKeep = true;
  navigator.storage?.persist?.().catch(() => {});
}

// ═══════════ TWO COPIES BECOME ONE ═══════════
// state.gone remembers what you removed on purpose, so no other copy brings it back: when it was removed, or minus the
// time you added it again. Keys: 'chat:<character>:<first message>', 'group:<id>', 'char:<id>', 'past:<id>', 'fav:<id>'.
const isGone = (key, ts = 0) => state.gone[key] > 0 && ts <= state.gone[key];
const fingerprint = text => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
const talked = list => (list || []).some(m => m.role === 'user');
const lastTs = list => (list?.length ? list[list.length - 1].ts || 0 : 0);
const messageSign = m => `${m.ts || 0}|${m.role}|${m.content}`;
// A chat is recognized by your first message in it, so a new chat with the same character is a different one.
const chatKey = (id, list) => { const m = (list || []).find(x => x.role === 'user'); return m ? `chat:${id}:${fingerprint(`${m.v || 0}|${messageSign(m)}`)}` : ''; };
// The same messages as a chat of its own, for one that comes back after it was removed.
const asNewChat = list => { const i = list.findIndex(m => m.role === 'user'); return list.map((m, n) => (n === i ? { ...m, v: Date.now() } : m)); };

const okImage = v => typeof v === 'string' && /^(data:image\/(png|jpe?g|webp|gif|avif);|https:\/\/|\/(portraits|api)\/|photo-)[^"'<>\s]+$/i.test(v);
const okCharacter = c => ({ ...c, image: okImage(c.image) ? c.image : '', color: /^#[0-9a-f]{3,8}$/i.test(c.color || '') ? c.color : '#7c3aed' });
const okMessages = list => (Array.isArray(list) ? list : []).filter(m => m && typeof m.content === 'string' && (m.role === 'user' || m.role === 'assistant'))
  .map(m => (m.image && !okImage(m.image) ? { ...m, image: undefined } : m));

// The same chat from two places. Returns nothing if there is nothing new in `theirs`.
// One is a later state of the other: the newest wins. Two separate chats with the same character: both, in order of time.
function joinChats(mine, theirs) {
  if (!talked(theirs) && mine.length) return null;
  if (!talked(mine)) return theirs;
  if (chatKey('', mine) === chatKey('', theirs)) {
    const later = lastTs(theirs) - lastTs(mine);
    return later > 0 || (later === 0 && theirs.length > mine.length) ? theirs : null;
  }
  const have = new Set(mine.map(messageSign)), extra = theirs.filter(m => !have.has(messageSign(m)));
  if (!extra.some(m => m.role === 'user')) return null;
  return [...mine, ...extra].sort((a, b) => (a.ts || 0) - (b.ts || 0));
}

// Adds another copy (second storage, other tab, online copy, backup file) to what is here. Nothing that is here gets lost.
// sync: what you removed on purpose stays removed. A backup you load yourself brings it back.
// older: that copy was saved before this one, so the chats both have are fine as they are here.
function unite(data, { sync = false, older = false } = {}) {
  const plain = o => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
  const okId = id => /^[\w-]+$/.test(id);
  let chats = 0, characters = 0, changed = false;

  if (sync) {
    let news = false;
    for (const [key, at] of Object.entries(plain(data.gone))) {
      if (!/^[\w:-]+$/.test(key) || !Number.isFinite(at) || Math.abs(at) <= Math.abs(state.gone[key] || 0)) continue;
      state.gone[key] = at;
      news = true;
    }
    if (news) {
      changed = true;
      for (const [id, list] of Object.entries(state.chats)) if (talked(list) && isGone(chatKey(id, list), lastTs(list))) { cancelReply(id); delete state.chats[id]; }
      for (const [id, g] of Object.entries(state.groupChats)) if (isGone(`group:${id}`, lastTs(g.messages))) { cancelReply(groupKey(id)); delete state.groupChats[id]; }
      state.customCharacters = state.customCharacters.filter(c => !isGone(`char:${c.id}`));
      state.past = state.past.filter(p => !isGone(`past:${p.id}`));
      state.favorites = state.favorites.filter(f => !isGone(`fav:${f}`));
      for (const key of Object.keys(state.memories)) keptNotes(key);
    }
  }
  const back = key => { if (state.gone[key] > 0) state.gone[key] = -Date.now(); };

  for (const [id, list] of Object.entries(plain(data.chats))) {
    if (!okId(id)) continue;
    const mine = state.chats[id] || [];
    let theirs = okMessages(list);
    if (!theirs.length || (theirs.length <= 1 && mine.length)) continue;
    const same = talked(mine) && chatKey(id, mine) === chatKey(id, theirs);
    if (isGone(chatKey(id, theirs), sync ? lastTs(theirs) : 0)) { if (sync) continue; theirs = asNewChat(theirs); }
    // Both notebooks become one below, so the one that has read further counts.
    const read = Math.min(Number(plain(data.noted)[id]) || 0, theirs.length);
    if (same && read > (state.noted[id] || 0)) { state.noted[id] = read; changed = true; }
    if (same && older) continue;
    const all = joinChats(mine, theirs);
    if (same) {
      // Both went on separately from the same start: the one that isn't continued is kept under "Earlier chats".
      const lost = all ? mine : theirs, kept = new Set((all || mine).map(messageSign));
      const pastId = `d${lastTs(lost)}-${lost.length}`;
      if (lost.filter(m => m.role === 'user' && !kept.has(messageSign(m))).length > 1 && !state.past.some(p => p.id === pastId) && !isGone(`past:${pastId}`)) {
        state.past.push({ id: pastId, key: id, name: nameOf(id), at: lastTs(lost), why: 'other', list: lost });
        changed = true;
      }
    }
    if (!all) continue;
    if (mine.length) cancelReply(id);
    state.chats[id] = all;
    if (!same) state.noted[id] = all === theirs ? read : 0;
    if (talked(all)) chats++;
    changed = true;
  }

  for (const [key, text] of Object.entries(plain(data.memories))) {
    // Notes from before version 37 were often wrong: those chats are read again instead.
    if (typeof text !== 'string' || !okId(key.replace(/^group:/, '')) || (!data.noted && talked(plain(data.chats)[key]))) continue;
    const lines = text.split('\n');
    if (!sync) for (const l of lines) back(noteKey(key, l.replace(/^[\s\-•*+]+/, '').trim()));
    if (joinNotes(key, lines, { sync: true })) changed = true;
  }

  const have = new Set(state.customCharacters.map(c => c.id));
  for (const c of Array.isArray(data.customCharacters) ? data.customCharacters : []) {
    if (!c || typeof c.name !== 'string' || !okId(c.id || '') || have.has(c.id) || (sync && isGone(`char:${c.id}`))) continue;
    have.add(c.id);
    state.customCharacters.push(okCharacter(c));
    back(`char:${c.id}`);
    characters++;
    changed = true;
  }

  for (const [id, g] of Object.entries(plain(data.groupChats))) {
    if (!g || !okId(id) || !Array.isArray(g.messages) || !Array.isArray(g.characters) || lastTs(g.messages) <= lastTs(state.groupChats[id]?.messages) || (sync && isGone(`group:${id}`, lastTs(g.messages)))) continue;
    if (state.groupChats[id]) cancelReply(groupKey(id));
    state.noted[groupKey(id)] = Math.min(Number(plain(data.noted)[groupKey(id)]) || 0, g.messages.length);
    state.groupChats[id] = { ...g, title: String(g.title || ''), messages: okMessages(g.messages), characters: g.characters.filter(c => c && typeof c.name === 'string' && okId(c.id || '')).map(okCharacter) };
    back(`group:${id}`);
    chats++;
    changed = true;
  }

  const past = new Set(state.past.map(p => p.id));
  for (const p of Array.isArray(data.past) ? data.past : []) {
    if (!p || !okId(p.id || '') || !okId(p.key || '') || past.has(p.id) || (sync && isGone(`past:${p.id}`))) continue;
    state.past.push({ ...p, name: String(p.name || ''), at: Number(p.at) || 0, list: okMessages(p.list), char: typeof p.char?.name === 'string' && okId(p.char.id || '') ? okCharacter(p.char) : undefined });
    back(`past:${p.id}`);
    changed = true;
  }
  state.past.sort((a, b) => b.at - a.at);

  for (const f of Array.isArray(data.favorites) ? data.favorites : []) if (typeof f === 'string' && !state.favorites.includes(f) && !(sync && isGone(`fav:${f}`))) { state.favorites.push(f); back(`fav:${f}`); changed = true; }
  for (const f of ME_FIELDS) if (typeof plain(data.me)[f] === 'string' && data.me[f] && !state.me?.[f]) { state.me = { ...(state.me || {}), [f]: data.me[f].slice(0, 400) }; changed = true; }
  return { chats, characters, changed };
}

// ═══════════ EARLIER CHATS ═══════════
// Nothing you clear or delete is gone at once. It moves to state.past and can be brought back from the Messages page.
const PAST_DAYS = 30;
const nameOf = id => getAllCharacters().find(c => c.id === id)?.name || '';
const PAST_WHY = { new: 'Ended with New Chat', edit: 'Before you edited a message', other: 'From your other device', deleted: 'Deleted', character: 'Character you deleted' };

function setAside(charId, why) {
  const list = state.chats[charId] || [];
  const char = why === 'character' ? state.customCharacters.find(c => c.id === charId) : undefined;
  cancelReply(charId);
  if (talked(list) || char) state.past.unshift({ id: newJobId().slice(0, 14), key: charId, name: nameOf(charId), at: Date.now(), why, list: talked(list) ? list : [], memory: state.memories[charId], noted: state.noted[charId], char });
  else photoStore.remove(list);
  if (talked(list)) state.gone[chatKey(charId, list)] = Math.max(Date.now(), lastTs(list));
  delete state.chats[charId];
  delete state.unread[charId];
  delete state.noted[charId];
  // In a new chat she still knows you. After deleting the chat she doesn't.
  if (why !== 'new') for (const line of notesOf(charId)) dropNote(charId, line);
}

async function bringBack(pastId) {
  const item = state.past.find(p => p.id === pastId);
  if (!item) return;
  if (item.char && !state.customCharacters.some(c => c.id === item.key)) {
    state.customCharacters.push(item.char);
    state.gone[`char:${item.key}`] = -Date.now();
    saveCustomCharacters();
    renderMyCharacters();
  }
  if (item.list.length) {
    // The chat that is there now takes its place under "Earlier chats".
    setAside(item.key, 'new');
    state.chats[item.key] = asNewChat(item.list);
    const lines = String(item.memory || '').split('\n').map(l => l.replace(/^[\s\-•*+]+/, '').trim()).filter(Boolean);
    for (const l of lines) if (state.gone[noteKey(item.key, l)]) state.gone[noteKey(item.key, l)] = -Date.now();
    // Without a count the notes are from before version 37: the chat is read again.
    if (item.noted) joinNotes(item.key, lines);
    state.noted[item.key] = item.noted || 0;
  }
  state.past = state.past.filter(p => p !== item);
  state.gone[`past:${item.id}`] = Date.now();
  saveState();
  await showLoadedChats();
  if (item.list.length) openChat(item.key); else navigateTo('my-characters');
}

function dropPast(pastId) {
  const item = state.past.find(p => p.id === pastId);
  if (!item) return;
  state.past = state.past.filter(p => p !== item);
  state.gone[`past:${pastId}`] = Date.now();
  // A photo that is still in another chat stays.
  const used = new Set([...Object.values(state.chats), ...state.past.map(p => p.list)].flat().map(m => m.image));
  photoStore.remove(item.list.filter(m => !used.has(m.image)));
}
function tidyPast() {
  const old = state.past.filter(p => p.why !== 'new' && p.why !== 'other' && Date.now() - p.at > PAST_DAYS * 864e5);
  old.forEach(p => dropPast(p.id));
  if (old.length) saveState();
}

function renderPast() {
  const box = document.getElementById('past-chats');
  box.hidden = !state.past.length;
  document.getElementById('past-list').innerHTML = state.past.map(p => {
    const last = p.list[p.list.length - 1], name = p.name || p.char?.name || 'Chat';
    return `
      <div class="past-item">
        <div class="msg-info">
          <div class="msg-name">${escapeHtml(name)}</div>
          <div class="msg-preview">${escapeHtml((last?.content || p.char?.description || '').replace(/\*/g, '').slice(0, 80))}</div>
          <div class="past-why">${PAST_WHY[p.why] || 'Earlier chat'} · ${new Date(p.at).toLocaleDateString([], { month: 'short', day: 'numeric' })} · ${p.list.length} messages</div>
        </div>
        <button type="button" class="past-back" data-back="${p.id}">Bring back</button>
        <button type="button" class="past-drop" data-drop="${p.id}" aria-label="Delete ${escapeHtml(name)} for good">&times;</button>
      </div>`;
  }).join('');
}
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('past-list').addEventListener('click', e => {
    const { back, drop } = e.target.closest('button')?.dataset || {};
    if (back) bringBack(back);
    if (drop && confirm('Delete this chat for good? This can\'t be undone.')) { dropPast(drop); saveState(); renderPast(); }
  });
});

// ═══════════ OPEN IN TWO TABS ═══════════
// The newest save counts, and whatever only this tab has is added to it.
const savedAtOf = text => Number(/^\{"savedAt":(\d+)/.exec((text || '').slice(0, 40))?.[1]) || 0;
async function syncFromOtherTab() {
  if (appLock.wiped) return;
  let text = localStorage.getItem('polybuzz-state');
  if (!text && !vault.hold) {
    text = await vault.get('polybuzz-state').catch(() => '');
    if (savedAtOf(text) > (state.savedAt || 0)) recovered.set('polybuzz-state', text);
  }
  if (savedAtOf(text) <= (state.savedAt || 0)) return;
  const mine = { ...state };
  loadState();
  loadCustomCharacters();
  const { pending } = state; // Replies the other tab is waiting for stay its own.
  state.pending = {};
  unite(mine, { sync: true });
  state.pending = pending;
  findOldCharacters().then(updateMessagesPage);
  updateBadge();
  if (!document.querySelector('#chat-messages .editing')) {
    if (state.currentPage === 'chat' && state.currentCharacter) renderMessages(true);
    if (state.currentPage === 'group-chat') renderGroupMessages();
  }
}
// Right before this tab saves: messages another tab has saved in the meantime are taken in first, not overwritten.
function takeOtherTabFirst() {
  const text = localStorage.getItem('polybuzz-state');
  if (savedAtOf(text) <= (state.savedAt || 0)) return;
  try {
    const other = JSON.parse(text), before = { ...state.chats };
    unite(other, { sync: true });
    for (const [key, p] of Object.entries(other.pending || {})) if (!state.pending[key] && state.chats[key] !== before[key]) state.pending[key] = p;
  } catch (err) { console.warn('Other tab not readable:', err?.message); }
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
