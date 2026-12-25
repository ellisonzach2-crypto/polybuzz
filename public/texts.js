// ═══════════ SHE TEXTS YOU FIRST (off until you turn it on) ═══════════
// When you leave the app, a few plans go to the server: who texts, and when. Coming back collects what they wrote and
// cancels the rest. If the server forgot the plans (a restart), whoever was due texts you right after you open the app.
const HOUR = 60 * 60 * 1000;
const TOO_YOUNG = 'Every character and everyone chatting here has to be 18 or older';

const herTexts = {
  settings() { return state.settings.texts = { on: false, often: 'some', from: '09:00', to: '23:00', off: [], ...(state.settings.texts || {}) }; },
  owner() { return state.settings.device = state.settings.device || newJobId(); },

  // The ones you have really talked with, latest first.
  people() {
    const known = new Set(getAllCharacters().filter(c => !c.readOnly).map(c => c.id));
    return Object.entries(state.chats)
      .filter(([id, list]) => known.has(id) && list?.some(m => m.role === 'user') && !list.some(m => m.content?.startsWith(TOO_YOUNG)))
      .sort((a, b) => (b[1].at(-1).ts || 0) - (a[1].at(-1).ts || 0)).map(([id]) => id);
  },

  // Random moments inside your hours, for the coming days.
  times(now = Date.now()) {
    const { often, from, to } = this.settings();
    const perDay = often === 'lots' ? 3 : 1, days = often === 'lots' ? 2 : 3, gap = often === 'lots' ? 0.75 * HOUR : 2 * HOUR;
    const at = (day, clock) => { const d = new Date(now); d.setDate(d.getDate() + day); const [h, m] = clock.split(':').map(Number); d.setHours(h || 0, m || 0, 0, 0); return d.getTime(); };
    const today = (state.settings.textLog || []).filter(t => t > at(0, '00:00')).length;
    const out = [];
    for (let day = 0; day < days; day++) {
      const start = at(day, from), end = to > from ? at(day, to) : at(day + 1, to);
      const open = Math.max(start, now + gap);
      const count = Math.max(0, perDay - (day === 0 ? today : 0));
      if (end - open < 0.5 * HOUR) continue;
      for (let i = 0; i < count; i++) {
        const part = (end - open) / count;
        out.push(Math.round(open + part * (i + 0.15 + Math.random() * 0.7)));
      }
    }
    return out;
  },

  plan() {
    const { off } = this.settings();
    const people = this.people().filter(id => !off.includes(id) && !isWaiting(id)).slice(0, 8);
    if (!people.length) return [];
    let last = null;
    return this.times().map((at, i) => {
      // The one you just talked with texts first, then mostly the ones you like to talk with.
      const pool = people.length > 1 ? people.filter(id => id !== last) : people;
      last = i === 0 ? people[0] : pool[Math.floor(Math.random() ** 2 * pool.length)];
      return { id: newJobId(), charId: last, at };
    });
  },

  bodyFor(charId) {
    const req = chatRequest(charId, { first: true });
    return req && { ...req.body, messages: req.body.messages.slice(-12) };
  },

  leave() {
    if (!this.settings().on || this.away) return;
    this.away = true;
    let plans = this.plan().map(p => ({ ...p, body: this.bodyFor(p.charId) })).filter(p => p.body);
    const pack = () => JSON.stringify({ owner: this.owner(), seq: Date.now(), plans, push: notifications.subscription || undefined, hideName: hideNames() });
    // Browsers let at most 64 KB out while closing.
    while (plans.length && new Blob([pack()]).size > 58000) plans = plans.slice(0, -1);
    state.settings.textPlans = plans.map(({ charId, at }) => ({ charId, at }));
    saveState();
    if (plans.length) fetch('/api/later', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: pack(), keepalive: true }).catch(() => {});
  },

  async back() {
    this.away = false;
    const planned = state.settings.textPlans || [];
    if (!planned.length || this.collecting) return;
    this.collecting = true;
    try {
      const res = await fetch(`/api/later/${this.owner()}?seq=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) return;
      const { texts } = await res.json();
      state.settings.textPlans = [];
      const wrote = new Set();
      for (const t of texts.sort((a, b) => a.at - b.at)) if (this.receive(t)) wrote.add(t.charId);
      saveState();
      if (texts.length) fetch(`/api/later/${this.owner()}`, { method: 'DELETE' }).catch(() => {});
      if (wrote.size) {
        updateMessagesPage();
        updateBadge();
        playNotifSound();
        const names = [...wrote].filter(id => !onChat(id)).map(id => getAllCharacters().find(c => c.id === id)?.name).filter(Boolean);
        if (names.length) showToast(`${names.length > 2 ? `${names[0]} and ${names.length - 1} others` : names.join(' and ')} texted you`);
      }
      // Planned, due, but not written: she does it now.
      const missed = [...new Set(planned.filter(p => p.at <= Date.now() && !wrote.has(p.charId)).map(p => p.charId))].slice(0, 2);
      if (this.settings().on) for (const id of missed) if (!isWaiting(id) && this.people().includes(id)) { this.log(Date.now()); askForReply(id, { first: true }); }
    } catch (err) { console.warn('Her texts are not here yet:', err.message); } finally { this.collecting = false; }
  },

  log(at) { state.settings.textLog = [...(state.settings.textLog || []), at].slice(-12); },

  receive({ id, charId, text, at }) {
    const char = getAllCharacters().find(c => c.id === charId);
    const messages = state.chats[charId];
    const content = cleanAIText(text, char?.name);
    // A chat you deleted stays deleted, and nothing arrives twice.
    if (!char || !messages?.length || !content || messages.some(m => m.textId === id)) return false;
    messages.push({ role: 'assistant', content, ts: replyTime(messages, at), first: true, textId: id });
    this.log(at);
    if (onChat(charId)) redrawChat(charId); else state.unread[charId] = true;
    return true;
  },

  cancel() {
    state.settings.textPlans = [];
    fetch(`/api/later/${this.owner()}?seq=${Date.now()}`).then(() => fetch(`/api/later/${this.owner()}`, { method: 'DELETE' })).catch(() => {});
  },

  sync() {
    const s = this.settings();
    const on = document.getElementById('texts-on');
    if (!on) return;
    on.checked = s.on;
    document.getElementById('texts-options').hidden = !s.on;
    document.querySelectorAll('.often-btn').forEach(b => b.classList.toggle('active', b.dataset.often === s.often));
    document.getElementById('texts-from').value = s.from;
    document.getElementById('texts-to').value = s.to;
    const people = this.people().slice(0, 12).map(id => getAllCharacters().find(c => c.id === id));
    document.getElementById('texts-who').innerHTML = people.length
      ? people.map(c => `<button type="button" class="who-chip${s.off.includes(c.id) ? '' : ' active'}" data-id="${escapeHtml(c.id)}" aria-pressed="${!s.off.includes(c.id)}">${escapeHtml(c.name)}</button>`).join('')
      : '<span class="settings-desc">Nobody yet. Chat with someone first, and she can text you.</span>';
  },
};

document.addEventListener('visibilitychange', () => { if (document.hidden) herTexts.leave(); else herTexts.back(); });
window.addEventListener('pagehide', () => herTexts.leave());

document.addEventListener('DOMContentLoaded', () => {
  const changed = () => { saveState(); herTexts.sync(); };
  document.getElementById('texts-on')?.addEventListener('change', async e => {
    herTexts.settings().on = e.target.checked;
    if (!e.target.checked) herTexts.cancel();
    changed();
    if (e.target.checked && !state.settings.notify && notifications.supported()) await notifications.turn(true);
  });
  document.querySelectorAll('.often-btn').forEach(b => b.addEventListener('click', () => { herTexts.settings().often = b.dataset.often; changed(); }));
  for (const side of ['from', 'to']) document.getElementById(`texts-${side}`)?.addEventListener('change', e => { if (e.target.value) { herTexts.settings()[side] = e.target.value; changed(); } });
  document.getElementById('texts-who')?.addEventListener('click', e => {
    const id = e.target.closest('.who-chip')?.dataset.id;
    if (!id) return;
    const s = herTexts.settings();
    s.off = s.off.includes(id) ? s.off.filter(x => x !== id) : [...s.off, id];
    changed();
  });
});
