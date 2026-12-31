// ═══════════ REPLIES THAT ARRIVE EVEN IF YOU LEAVE ═══════════
// Every message is handed to the server as a job with a secret id. The server finishes the reply even when the app or
// browser is closed, and this file collects it: right away, or the next time the app is opened.
// state.pending[key] = { id, sent, have, redoOf, cloud }; key is a character id, or 'group:<id>' for a group chat.
const groupKey = gcId => `group:${gcId}`;
const isWaiting = key => !!(key && state.pending[key]);
const collecting = new Map(); // key -> { since, status, wake } while this tab is collecting

function newJobId() {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function askForReply(key, extra = {}) {
  cancelReply(key);
  state.pending[key] = { id: newJobId(), have: 0, ...extra };
  saveState();
  showTyping();
  collectReply(key);
}

// Sending again, starting over or deleting the chat replaces a reply that is still being written.
function cancelReply(key) {
  const p = state.pending[key];
  if (!p) return;
  delete state.pending[key];
  if (p.redoOf) (state.chats[key] = state.chats[key] || []).push(p.redoOf);
  dropJob(p.id);
  collecting.get(key)?.wake();
}
const dropJob = id => fetch(`/api/reply/${id}`, { method: 'DELETE', keepalive: true }).catch(() => {});

// ---- what the server needs to write the reply
const forServer = ({ image, ...char }) => (/^data:/.test(image || '') ? char : { ...char, image });
// The newest messages go along in full. Of older ones only yours are sent, for the 18+ check.
const recentMessages = list => list.filter((m, i) => !isAppNote(m) && (m.role === 'user' || i >= list.length - READ_BACK));

function chatRequest(charId, p) {
  const char = getAllCharacters().find(c => c.id === charId);
  if (!char) return null;
  // Her written opener is her real first message. A custom character's scenario (or an opener from an
  // older version) only sets the scene, so the model gets that as context instead.
  const history = state.chats[charId] || [];
  const openerText = openingLine(char);
  const isOpener = (m, i) => m.opener || (i === 0 && m.role === 'assistant' && m.content === openerText);
  const isScene = (m, i) => isOpener(m, i) && (!!char.scenario || m.content !== (char.greeting || '').trim());
  const oldPhoto = m => /^\*(\[Scene image generated\]|sends you a photo)\*$/.test(m.content);
  const alone = p.first || p.call;
  const real = history.filter((m, i) => !isScene(m, i) && !oldPhoto(m));
  const about = real.slice(-4).map(m => m.content).join(' ');
  return {
    endpoint: '/api/chat',
    char,
    body: {
      messages: recentMessages(real.map(m => ({ role: m.role, content: m.content }))),
      character: forServer(history.some(isScene) && !char.scenario ? { ...char, scenario: history.find(isScene).content } : char),
      mode: state.chatMode,
      memories: notesFor(charId, about, p.first ? 2500 : 7000),
      moments: p.first ? undefined : momentsFor(real),
      scene: p.first ? undefined : sceneFor(charId, history),
      clock: clockFor(real),
      me: aboutMe(),
      first: p.first ? { lastAt: history.at(-1)?.ts, tz: new Date().getTimezoneOffset() } : undefined,
      call: p.call, pickup: p.pickup, nudge: p.nudge,
      photo: !alone && asksForPhoto(history),
      avoid: p.redoOf ? (p.redoOf.alts || [p.redoOf.content]) : undefined,
    },
  };
}

// Everyone in the group who hasn't answered your last message yet.
function nextSpeakers(gc) {
  const since = gc.messages.slice(gc.messages.findLastIndex(m => m.role === 'user') + 1);
  return gc.characters.filter(c => !since.some(m => m.charId === c.id));
}

function groupRequest(gcId) {
  const gc = state.groupChats[gcId];
  const speakers = gc ? nextSpeakers(gc) : [];
  if (!speakers.length) return null;
  const about = gc.messages.slice(-4).map(m => m.content).join(' ');
  // What she knows from your own chat, and what happened in this group.
  const knows = c => [notesFor(c.id, about, 4000), notesFor(groupKey(gcId), about, 3000)].filter(Boolean).join('\n');
  return {
    endpoint: '/api/group-chat',
    char: speakers[0],
    body: {
      group: true,
      messages: recentMessages(gc.messages.map(({ role, charName, content }) => ({ role, charName, content }))),
      characters: gc.characters.map(forServer),
      speakers: speakers.map(c => c.id),
      currentCharacter: forServer(speakers[0]),
      mode: state.chatMode,
      me: aboutMe(),
      memories: knows(speakers[0]),
      memoriesById: Object.fromEntries(speakers.map(c => [c.id, knows(c)])),
      moments: momentsFor(gc.messages),
      scene: sceneFor(groupKey(gcId), gc.messages),
      clock: clockFor(gc.messages),
    },
  };
}

const requestFor = (key, p) => (key.startsWith('group:') ? groupRequest(key.slice(6)) : chatRequest(key, p));

async function sendJob(key, id, body, signal, again) {
  const json = JSON.stringify({ ...body, id, key, pc: await pcLink.line() || undefined, engine: aiEngine() === 'local' ? 'local' : 'cloud', push: notifications.subscription || undefined, hideName: hideNames() || undefined });
  // keepalive lets the message out even if the app is closed this very second (browsers allow that up to 64 KB).
  // Some phone browsers can't always do that, so a second try is sent the normal way.
  const res = await fetch('/api/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: json, keepalive: !again && new Blob([json]).size < 60000, signal });
  if (!res.ok) throw new Error(`server error ${res.status}`);
}

// Another tab may have collected this reply already: take over what it saved.
function takenByOtherTab(key, id) {
  syncFromOtherTab();
  return state.pending[key]?.id !== id;
}

// Keeps going until the reply is here. Trouble on the way only makes it slower.
async function collectReply(key) {
  if (collecting.has(key)) return;
  const me = { since: Date.now(), status: '', wake() { this.woken = true; this.ctl?.abort(); this.nap?.(); } };
  collecting.set(key, me);
  const ticker = setInterval(() => showTyping(), 5000);
  let trouble = 0, dropped = 0;
  try {
    while (state.pending[key]) {
      const p = state.pending[key];
      const mine = () => state.pending[key]?.id === p.id;
      me.ctl = new AbortController();
      me.woken = false;
      const timer = setTimeout(() => me.ctl.abort(), 35000);
      try {
        if (!p.sent) {
          const req = getAllCharacters().find(c => c.id === key)?.readOnly ? null : requestFor(key, p);
          if (!req) { delete state.pending[key]; saveState(); break; }
          await checkServerAI();
          if (aiEngine() === 'device' && !p.cloud) {
            clearTimeout(timer);
            const text = await deviceTry(req, msg => { me.status = msg; showTyping(); });
            me.status = '';
            if (!mine()) continue;
            if (text) deliver(key, p, { text, charId: req.char.id, charName: req.char.name });
            else p.cloud = true;
            continue;
          }
          await sendJob(key, p.id, req.body, me.ctl.signal, trouble > 0);
          trouble = 0;
          if (mine()) { p.sent = true; saveState(); }
          continue;
        }
        // A connection that drops while waiting gets short questions instead of one long one.
        const quick = collecting.size > 3 || dropped > 1;
        const res = await fetch(`/api/reply/${p.id}?have=${p.have || 0}${quick ? '&quick=1' : ''}`, { signal: me.ctl.signal });
        if (!mine()) continue;
        const again = () => Object.assign(p, { id: newJobId(), sent: false, have: 0 });
        if (res.status === 404) {
          // The server restarted, or another tab was faster.
          if (!takenByOtherTab(key, p.id)) { again(); saveState(); }
          continue;
        }
        if (!res.ok) throw new Error(`server error ${res.status}`);
        const data = await res.json();
        if (!mine()) continue;
        trouble = 0;
        me.status = '';
        for (const reply of data.replies) if (mine()) deliver(key, p, reply);
        if (data.done && mine()) {
          // Someone still owes an answer: ask again.
          dropJob(p.id);
          again();
          saveState();
          if (requestFor(key, p)) await nap(me, 4000);
        } else if (!data.replies.length && quick) await nap(me, collecting.size > 3 ? 2500 : 1200);
      } catch (err) {
        if (me.woken) continue;
        trouble++;
        if (state.pending[key]?.sent) dropped++;
        console.warn('Reply not here yet:', err.message);
        me.status = navigator.onLine === false ? "You're offline. Your reply comes in as soon as you're back." : trouble > 1 ? 'Reconnecting…' : '';
        showTyping();
        await nap(me, Math.min(800 * trouble, 6000));
      } finally {
        clearTimeout(timer);
      }
    }
  } finally {
    clearInterval(ticker);
    collecting.delete(key);
    showTyping();
    // A new message may have come in while this one was finishing.
    if (state.pending[key]) collectReply(key);
  }
}

function nap(me, ms) {
  return new Promise(resolve => {
    const t = setTimeout(resolve, ms);
    me.nap = () => { clearTimeout(t); resolve(); };
  });
}

// Phones freeze the app in the background, so look again the moment it's back on screen.
function resumeReplies() {
  for (const key of Object.keys(state.pending)) {
    if (collecting.has(key)) collecting.get(key).wake();
    else collectReply(key);
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) resumeReplies(); });
window.addEventListener('pageshow', e => { if (e.persisted) resumeReplies(); });
window.addEventListener('online', resumeReplies);

// ---- putting a reply in the chat
const onChat = key => (key.startsWith('group:')
  ? state.currentPage === 'group-chat' && groupKey(state.currentGroupChat) === key
  : state.currentPage === 'chat' && state.currentCharacter?.id === key);

function redrawChat(key) {
  if (key.startsWith('group:')) { renderGroupMessages(); scrollGroupToBottom(); }
  else { renderMessages(); scrollToBottom(); }
}

function replyTime(list, at) {
  const last = list[list.length - 1]?.ts || 0;
  return Math.max(last + 1, Math.min(Date.now(), at || Date.now()));
}

// Saved first and shown second, so nothing is lost if the app closes while she's typing.
function deliver(key, p, reply) {
  if (key.startsWith('group:')) return deliverGroup(key, p, reply);
  const char = getAllCharacters().find(c => c.id === key);
  const text = cleanAIText(reply.text, char?.name);
  if (!char || !text) return;
  const messages = state.chats[key] = state.chats[key] || [];
  const onCall = p.call && voiceCall.active && voiceCall.char.id === key;
  const wantsPhoto = !p.first && !p.call && asksForPhoto(messages);
  const message = { role: 'assistant', content: text, ts: replyTime(messages, reply.at) };
  if (p.first) message.first = true;
  if (p.call) message.call = true;
  if (p.redoOf) message.alts = [...new Set([...(p.redoOf.alts || [p.redoOf.content]), text])].slice(-8);
  messages.push(message);
  delete state.pending[key];
  if (!onChat(key)) state.unread[key] = true;
  saveState();
  if (p.sent) dropJob(p.id);
  if (!onCall) playNotifSound();
  updateBadge();
  if (onCall) {
    voiceCall.answer(text);
    if (onChat(key)) redrawChat(key);
  } else if (onChat(key) && isAppNote(message)) redrawChat(key);
  else if (onChat(key)) {
    showTyping();
    const typed = typewriterEffect(document.getElementById('chat-messages'), text, char.image, char.name, () => {
      if (!typed.isConnected || !onChat(key)) return;
      refreshMessageTools();
      scrollToBottom();
      characterVoice.auto(char, text);
      if (wantsPhoto) generateSceneImage();
    });
    typed.dataset.i = messages.length - 1;
    refreshMessageTools();
  } else {
    updateMessagesPage();
    showToast(`${char.name} texted you${p.first ? '' : ' back'}`);
  }
  updateMemoryIndicator();
  notebook.soon();
}

function deliverGroup(key, p, reply) {
  const gc = state.groupChats[key.slice(6)];
  const char = gc?.characters.find(c => c.id === reply.charId);
  if (p.sent) p.have = (p.have || 0) + 1;
  const text = cleanAIText(reply.text, char?.name);
  if (!char || !text) return;
  gc.messages.push({ role: 'assistant', charName: char.name, charId: char.id, content: text, ts: replyTime(gc.messages, reply.at) });
  const finished = !nextSpeakers(gc).length;
  if (finished) delete state.pending[key];
  if (!onChat(key)) state.unread[key] = true;
  saveState();
  if (finished && p.sent) dropJob(p.id);
  if (finished) notebook.soon();
  playNotifSound();
  if (onChat(key)) redrawChat(key);
  else { updateMessagesPage(); if (finished) showToast('Your group chat has new messages'); }
}

// ---- the three dots
function waitNote(key) {
  const me = collecting.get(key);
  if (me?.status) return me.status;
  return me && Date.now() - me.since > 20000 ? "Still writing. You can leave, she'll answer anyway." : '';
}

function showTyping() {
  const chat = document.getElementById('chat-messages');
  const charId = state.currentCharacter?.id;
  let dots = chat.querySelector(':scope > .typing-indicator');
  if (!isWaiting(charId)) dots?.remove();
  else {
    if (!dots) {
      dots = document.createElement('div');
      dots.className = 'typing-indicator';
      dots.innerHTML = '<span></span><span></span><span></span><em class="typing-status"></em>';
    }
    if (chat.lastElementChild !== dots) { chat.appendChild(dots); scrollToBottom(); }
    dots.querySelector('.typing-status').textContent = waitNote(charId);
  }

  const group = document.getElementById('gc-messages');
  const key = groupKey(state.currentGroupChat);
  const next = isWaiting(key) && state.groupChats[state.currentGroupChat] ? nextSpeakers(state.groupChats[state.currentGroupChat])[0] : null;
  let bubble = group?.querySelector(':scope > .group-typing');
  if (!next) { bubble?.remove(); return; }
  if (!bubble || bubble.dataset.id !== next.id) {
    bubble?.remove();
    bubble = document.createElement('div');
    bubble.className = 'chat-bubble char group-typing';
    bubble.dataset.id = next.id;
    bubble.innerHTML = `<div class="bubble-content"><div class="sender" style="color:${next.color || '#7c3aed'}">${escapeHtml(next.name)}</div><div class="typing-indicator"><span></span><span></span><span></span><em class="typing-status"></em></div></div>`;
  }
  if (group.lastElementChild !== bubble) { group.appendChild(bubble); scrollGroupToBottom(); }
  bubble.querySelector('.typing-status').textContent = waitNote(key);
}

// ═══════════ "SHE TEXTED YOU" NOTIFICATIONS (off until you turn them on) ═══════════
const notifications = {
  subscription: null,
  supported: () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,

  // The server makes new keys whenever it restarts, so the subscription is checked on every start.
  async connect() {
    this.subscription = null;
    if (!state.settings.notify || !this.supported() || Notification.permission !== 'granted') return false;
    const { key } = await fetch('/api/push-key').then(r => r.json());
    if (!key) return false;
    const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    const known = sub && new Uint8Array(sub.options.applicationServerKey || []);
    if (sub && (known.length !== bytes.length || known.some((b, i) => b !== bytes[i]))) { await sub.unsubscribe(); sub = null; }
    sub = sub || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
    this.subscription = sub.toJSON();
    return true;
  },

  async turn(on) {
    state.settings.notify = false;
    if (on) {
      if (!this.supported()) showToast(isMobileDevice() ? 'On iPhone, add PolyBuzz to your Home Screen first, then turn this on there.' : "This browser can't show notifications.");
      else if (await Notification.requestPermission() !== 'granted') showToast('Notifications are blocked. Allow them for PolyBuzz in your browser or phone settings.');
      else {
        state.settings.notify = true;
        const ok = await this.connect().catch(err => { console.warn('Notifications:', err.message); return false; });
        if (!ok) { state.settings.notify = false; showToast("Notifications couldn't be turned on in this browser."); }
      }
    } else {
      this.subscription = null;
      await navigator.serviceWorker?.ready.then(r => r.pushManager?.getSubscription()).then(s => s?.unsubscribe()).catch(() => {});
    }
    saveState();
    const box = document.getElementById('notify-toggle');
    if (box) box.checked = !!state.settings.notify;
  },
};

function openWaiting(key) {
  if (!key) return;
  if (key.startsWith('group:')) { if (state.groupChats[key.slice(6)]) openGroupChat(key.slice(6)); }
  else if (getAllCharacters().some(c => c.id === key)) openChat(key);
}

function initReplies() {
  const box = document.getElementById('notify-toggle');
  if (box) {
    box.checked = !!state.settings.notify;
    box.addEventListener('change', () => notifications.turn(box.checked));
  }
  herTexts.back();
  notifications.connect().catch(err => console.warn('Notifications:', err.message)).finally(resumeReplies);
  navigator.serviceWorker?.addEventListener('message', e => openWaiting(e.data?.open));
  // A tapped notification opens the app at that chat.
  const wanted = new URLSearchParams(location.search).get('chat');
  if (wanted) { history.replaceState(null, '', '/'); openWaiting(wanted); }
}
