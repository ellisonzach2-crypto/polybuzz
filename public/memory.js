// ═══════════ WHAT SHE REMEMBERS ═══════════
// Three kinds of memory go along with every message:
//  1. the newest messages, word for word
//  2. her notebook: facts about you, about her and about the two of you. It only grows: new facts are added after every
//     few messages, nothing is rewritten, and what couldn't be noted is tried again later.
//  3. moments: older messages of this chat that have to do with what you just said
// state.memories[key] = lines of text, state.noted[key] = how many messages of the chat are in the notebook.
// key is a character id, or 'group:<id>' for a group chat.
const READ_BACK = 40; // the server reads this many of the newest messages
const READ_CHARS = 20000;
const NOTE_EVERY = 6, NOTE_PIECE = 14, NOTES_MAX = 500;

const notesOf = key => String(state.memories[key] || '').split('\n').map(l => l.replace(/^[\s\-•*+]+/, '').trim()).filter(Boolean);
const setNotes = (key, lines) => { if (lines.length) state.memories[key] = lines.map(l => `- ${l}`).join('\n'); else delete state.memories[key]; };
const noteKey = (key, line) => `mem:${key}:${fingerprint(line)}`;

// ---- words that say what a text is about
const EMPTY_WORDS = new Set("the a an and or but if so to of in on at for with from by about into out up down over off is are was were be been am do does did done have has had will would can could should may might must not no yes yeah yep nope ok okay lol lmao haha hey hi hello i you he she it we they me him her us them my your his its our their mine yours this that these those there here what who when where why how which just like really very too also some any all more most much many one two get got go going gone come came know think want say said tell told see look make made take let thing things something anything nothing now then again still ever never always maybe sure well good bad nice great day time today im ive ill id youre youve youll dont didnt doesnt cant couldnt wont isnt arent wasnt thats whats hes shes theyre lets gonna wanna gotta because than as back even only own way right little bit lot kind sort user remember forget".split(' '));
const stem = w => w.replace(/(?:ies)$/, 'y').replace(/(?:ing|ed|es|s|ly)$/, m => (w.length - m.length >= 3 ? '' : m));
const topicWords = text => String(text).toLowerCase().replace(/[\u2019']/g, '').match(/[\p{L}\p{N}]+/gu)?.filter(w => (w.length > 2 || /\d/.test(w)) && !EMPTY_WORDS.has(w)).map(stem) || [];

// The same fact in other words is not noted twice.
function sameNote(a, b) {
  const x = new Set(topicWords(a)), y = new Set(topicWords(b));
  if (!x.size || !y.size) return a.trim().toLowerCase() === b.trim().toLowerCase();
  const both = [...x].filter(w => y.has(w)).length;
  return both / Math.max(x.size, y.size) >= 0.8;
}
function joinNotes(key, extra, { sync = false } = {}) {
  const lines = notesOf(key), have = new Set(lines);
  for (const raw of extra) {
    const line = String(raw || '').replace(/\s+/g, ' ').replace(/^[\s\-•*+]+/, '').trim().slice(0, 260);
    if (line.length < 3 || have.has(line) || (sync ? isGone(noteKey(key, line)) : lines.some(l => sameNote(l, line)))) continue;
    lines.push(line);
    have.add(line);
  }
  if (lines.length === notesOf(key).length) return false;
  setNotes(key, lines.slice(-NOTES_MAX));
  return true;
}
function dropNote(key, line) {
  setNotes(key, notesOf(key).filter(l => l !== line));
  state.gone[noteKey(key, line)] = Date.now();
}

// Leaves out what was forgotten on purpose. Used when two copies become one.
const keptNotes = key => { const lines = notesOf(key), kept = lines.filter(l => !isGone(noteKey(key, l))); if (kept.length < lines.length) setNotes(key, kept); };

// How rare a word is in these texts: rare words say more about what is meant.
function rarity(texts) {
  const seen = new Map();
  for (const t of texts) for (const w of new Set(topicWords(t))) seen.set(w, (seen.get(w) || 0) + 1);
  return w => (seen.has(w) ? Math.log(1 + texts.length / seen.get(w)) : 0);
}

// Everything in the notebook if it fits, otherwise what fits the moment and what is newest.
function notesFor(key, about = '', chars = 7000) {
  const lines = notesOf(key);
  if (lines.join('\n').length <= chars) return lines.join('\n');
  const worth = rarity(lines), now = new Set(topicWords(about));
  const ranked = lines.map((line, i) => ({ line, i, score: topicWords(line).reduce((n, w) => n + (now.has(w) ? worth(w) : 0), 0) + (i / lines.length) * 0.8 + (i < 12 ? 0.8 : 0) }))
    .sort((a, b) => b.score - a.score);
  let left = chars;
  return ranked.filter(r => (left -= r.line.length + 1) > 0).sort((a, b) => a.i - b.i).map(r => r.line).join('\n');
}

// Older messages that have to do with what you just said, each with the message around it.
function momentsFor(list, max = 5) {
  let from = list.length;
  for (let chars = 0; from > 0 && list.length - from < READ_BACK && chars <= READ_CHARS; from--) chars += Math.min(2000, list[from - 1].content.length);
  const older = list.slice(0, from);
  if (older.length < 2) return undefined;
  const recent = list.slice(-4), last = [...recent].reverse().find(m => m.role === 'user')?.content || '';
  const ask = new Map();
  for (const m of recent) for (const w of topicWords(m.content)) ask.set(w, Math.max(ask.get(w) || 0, 0.35));
  for (const w of topicWords(last)) ask.set(w, 1);
  if (!ask.size) return undefined;
  const worth = rarity(list.map(m => m.content));
  const hits = older.map((m, i) => {
    const words = new Set(topicWords(m.content));
    let score = 0;
    for (const [w, n] of ask) if (words.has(w)) score += n * worth(w);
    return { i, score: score * (m.role === 'user' ? 1.15 : 1) / (1 + words.size / 60) };
  }).filter(h => h.score >= 1.6).sort((a, b) => b.score - a.score);
  const used = new Set(), out = [];
  for (const { i } of hits) {
    if (out.length >= max) break;
    // A message of yours comes with her answer, a line of hers with what you said before it.
    const from = older[i].role === 'user' ? i : Math.max(0, i - 1), pair = [from, from + 1].filter(n => older[n]);
    if (pair.some(n => used.has(n))) continue;
    pair.forEach(n => used.add(n));
    out.push({ at: older[i].ts, lines: pair.map(n => ({ role: older[n].role, name: older[n].charName, content: older[n].content.slice(0, 320) })) });
  }
  return out.length ? out.sort((a, b) => (a.at || 0) - (b.at || 0)) : undefined;
}

// Where the two are and what they are doing, noted together with the facts. Only while that part of the chat is still there.
const sceneFor = (key, list) => { const s = state.scenes[key]; return s && list.slice(-60).some(m => m.ts === s.at) ? s.text : undefined; };
const clockFor = list => ({ tz: new Date().getTimezoneOffset(), last: list.at(-1)?.role === 'user' ? list.at(-2)?.ts : list.at(-1)?.ts });

// ---- writing the notebook, one piece of one chat at a time, never while a reply is on its way
const notebook = {
  busy: false, timer: 0, failed: {},

  chat(key) {
    if (!key.startsWith('group:')) {
      const char = getAllCharacters().find(c => c.id === key);
      return char && !char.readOnly ? { list: state.chats[key] || [], char: forServer(char) } : null;
    }
    const gc = state.groupChats[key.slice(6)];
    return gc && { list: gc.messages, char: { name: gc.characters.map(c => c.name).join(' and '), description: gc.characters.map(c => `${c.name}: ${c.description || ''}`).join(' ').slice(0, 390), group: true } };
  },
  open(key) {
    const list = this.chat(key)?.list;
    return talked(list) ? list.length - Math.min(state.noted[key] || 0, list.length) : 0;
  },

  // The chat you're in first, then older chats that were never noted properly.
  next() {
    const waits = k => (this.failed[k]?.until || 0) > Date.now();
    const keys = [...Object.keys(state.chats), ...Object.keys(state.groupChats).map(groupKey)].filter(k => this.open(k) >= NOTE_EVERY && !waits(k));
    const newest = k => lastTs(this.chat(k).list);
    return keys.sort((a, b) => newest(b) - newest(a))[0];
  },
  soon(ms = 4000) { clearTimeout(this.timer); this.timer = setTimeout(() => this.work(), ms); },

  async work() {
    if (this.busy || document.hidden || navigator.onLine === false || appLock.wiped || vault.hold) return;
    if (Object.keys(state.pending).length) return this.soon(6000);
    const key = this.next();
    if (!key) return;
    this.busy = true;
    let again = 12000;
    try { if (!await this.note(key)) again = 45000; } catch (err) { again = 45000; console.warn('Notes later:', err.message); }
    this.busy = false;
    this.soon(again);
  },

  async note(key) {
    const { list, char } = this.chat(key), from = Math.min(state.noted[key] || 0, list.length);
    const piece = list.slice(from, from + NOTE_PIECE), sign = messageSign(piece.at(-1));
    const small = ({ role, charName, content }) => ({ role, charName, content: String(content).slice(0, 700) });
    const words = piece.map(m => m.content).join(' ');
    const known = notesFor(key, words, 6000).split('\n').filter(Boolean);
    const pc = await pcLink.line() || undefined;
    const res = await fetch('/api/notes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(130000),
      body: JSON.stringify({ pc, messages: piece.map(small), before: list.slice(Math.max(0, from - 4), from).map(small), character: char, known, scene: sceneFor(key, list), me: aboutMe(), clock: { tz: new Date().getTimezoneOffset(), at: piece.at(-1).ts }, engine: aiEngine() === 'local' ? 'local' : 'cloud' }),
    });
    const out = res.ok ? await res.json() : { retry: true };
    // The chat was changed or cleared in the meantime: it is read again from where it is now.
    const now = this.chat(key)?.list || [];
    if (!now[from + piece.length - 1] || messageSign(now[from + piece.length - 1]) !== sign) return true;
    if (out.retry) {
      const f = this.failed[key] = { n: (this.failed[key]?.n || 0) + 1 };
      f.until = Date.now() + Math.min(f.n, 6) * 60000;
      // A piece that never works must not stop the rest of the chat. The moments still find it.
      if (f.n < 6) return false;
    }
    delete this.failed[key];
    for (const [i, text] of out.change || []) if (known[i] && typeof text === 'string') { dropNote(key, known[i]); joinNotes(key, [text]); }
    joinNotes(key, out.add || []);
    if (typeof out.scene === 'string') state.scenes[key] = { text: out.scene.slice(0, 260), at: piece.at(-1).ts };
    state.noted[key] = from + piece.length;
    saveState();
    updateMemoryIndicator();
    if (memorySheet.key === key) memorySheet.draw();
    return true;
  },
};

// ---- the page behind the "remembers" button in a chat
const memorySheet = {
  key: '',
  el: id => document.getElementById(id),
  open(key, name) {
    this.key = key;
    this.name = name;
    this.el('memory-title').textContent = `What ${name} remembers`;
    this.draw();
    this.el('memory-overlay').classList.add('show');
    notebook.soon(300);
  },
  close() { this.key = ''; this.el('memory-overlay').classList.remove('show'); },
  draw() {
    const lines = notesOf(this.key), first = this.name.split(' ')[0];
    const group = line => (/^(?:the )?user\b/i.test(line) ? 0 : line.startsWith(first) ? 1 : 2);
    const titles = ['About you', `About ${first}`, 'The two of you'];
    // Shown the way you would say it: "User has a dog" becomes "You have a dog".
    const verb = v => ({ is: 'are', has: 'have', was: 'were', does: 'do', "isn't": "aren't", "hasn't": "haven't", "wasn't": "weren't", "doesn't": "don't" }[v] || (/(?:sses|shes|ches|xes|zzes|oes)$/.test(v) ? v.slice(0, -2) : /[^aeiou]ies$/.test(v) && v.length > 4 ? v.slice(0, -3) + 'y' : /[^s]s$/.test(v) ? v.slice(0, -1) : v));
    const shown = line => line.replace(/^(?:the )?user(?:'s|\u2019s)\b/i, 'Your').replace(/^(?:the )?user:?\s+((?:never|always|also|really|still|often|usually|secretly|currently) )?([a-z'\u2019]+)/i, (_, how, v) => `You ${how || ''}${verb(v.replace('\u2019', "'"))}`);
    const open = notebook.open(this.key);
    this.el('memory-list').innerHTML = titles.map((title, g) => {
      const mine = lines.filter(l => group(l) === g).reverse();
      return mine.length ? `<h4>${escapeHtml(title)}</h4>${mine.map(l => `<div class="memory-line"><span>${escapeHtml(shown(l))}</span><button type="button" data-line="${escapeHtml(l)}" aria-label="Forget this">&times;</button></div>`).join('')}` : '';
    }).join('') || '<p class="settings-desc">Nothing noted yet. It fills up by itself while you two chat.</p>';
    this.who();
    this.el('memory-note').textContent = open >= NOTE_EVERY ? `Still reading back: ${open} messages to go.` : '';
    this.el('memory-clear').hidden = !lines.length;
  },
  // What you decided about the two of you ("you're my wife", "call me Danny"). It's read from the chat itself.
  async who() {
    const key = this.key, chat = !key.startsWith('group:') && notebook.chat(key);
    if (!chat) return;
    const messages = chat.list.filter(m => m.role === 'user').map(({ role, content }) => ({ role, content }));
    const res = await fetch('/api/who', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages, character: chat.char }) }).then(r => r.json()).catch(() => null);
    if (this.key !== key || !res?.lines?.length || this.el('memory-list').querySelector('.memory-who')) return;
    const mine = l => l.replace(/^The user said: /, 'You said: ').replace(/\bThe user's\b/g, 'Your').replace(/\bthe user's\b/g, 'your').replace(/^The user is\b/, 'You are').replace(/^The user and (.+?) are\b/, 'You and $1 are').replace(/^The user\b/, 'You').replace(/^They live\b/, 'You two live');
    this.el('memory-list').querySelector(':scope > p')?.remove();
    this.el('memory-list').insertAdjacentHTML('afterbegin', `<div class="memory-who"><h4>Always true, because you said so</h4>${res.lines.map(l => `<div class="memory-line"><span>${escapeHtml(mine(l))}</span></div>`).join('')}</div>`);
  },
  add(text) {
    let line = text.replace(/\s+/g, ' ').trim();
    if (!line) return;
    // "I have a cat" / "my cat is called Tom" become facts about the user.
    line = line.replace(/^i(?:'|\u2019)?m\b/i, 'User is').replace(/^i am\b/i, 'User is').replace(/^i have\b/i, 'User has').replace(/^i(?:'|\u2019)ve\b/i, 'User has').replace(/^my\b/i, "User's").replace(/^i\b/i, 'User:').replace(/^(?:you(?:'|\u2019)?re|you are|ur)\b/i, `${this.name.split(' ')[0]} is`).replace(/^you\b/i, `${this.name.split(' ')[0]}:`).replace(/( is|:)( .*)?\bmy\b/, (all) => all.replace(/\bmy\b/, "User's"));
    line = line[0].toUpperCase() + line.slice(1);
    delete state.gone[noteKey(this.key, line)];
    joinNotes(this.key, [line]);
    saveState();
    this.draw();
    updateMemoryIndicator();
  },
};

function updateMemoryIndicator() {
  const button = document.getElementById('memory-indicator');
  if (!button || !state.currentCharacter) return;
  const n = notesOf(state.currentCharacter.id).length;
  button.querySelector('span').textContent = n ? `Remembers ${n} thing${n === 1 ? '' : 's'}` : 'Memory';
  button.hidden = !!state.currentCharacter.readOnly;
}

document.addEventListener('visibilitychange', () => { if (!document.hidden) notebook.soon(8000); });
document.addEventListener('DOMContentLoaded', () => {
  notebook.soon(15000);
  document.getElementById('memory-indicator').addEventListener('click', () => { const c = state.currentCharacter; if (c) memorySheet.open(c.id, c.name); });
  document.getElementById('memory-close').addEventListener('click', () => memorySheet.close());
  document.getElementById('memory-overlay').addEventListener('click', e => { if (e.target.id === 'memory-overlay') memorySheet.close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && memorySheet.key) memorySheet.close(); });
  document.getElementById('memory-list').addEventListener('click', e => {
    const line = e.target.closest('button')?.dataset.line;
    if (!line) return;
    dropNote(memorySheet.key, line);
    saveState();
    memorySheet.draw();
    updateMemoryIndicator();
  });
  document.getElementById('memory-form').addEventListener('submit', e => {
    e.preventDefault();
    const box = document.getElementById('memory-new');
    memorySheet.add(box.value);
    box.value = '';
  });
  document.getElementById('memory-clear').addEventListener('click', () => {
    if (!confirm(`Make ${memorySheet.name} forget all of this?\n\nYour chat stays. What is in it can still come up.`)) return;
    for (const line of notesOf(memorySheet.key)) dropNote(memorySheet.key, line);
    // What was said until now isn't noted again.
    state.noted[memorySheet.key] = notebook.chat(memorySheet.key)?.list.length || 0;
    saveState();
    memorySheet.draw();
    updateMemoryIndicator();
  });
});
