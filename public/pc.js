// ═══════════ YOUR PC ANSWERS YOUR PHONE ═══════════
// The PC app can write the replies for your phone: about a second instead of ten. Both only need the same chat code.
const pcLink = {
  made: { code: '', line: '' }, timer: 0,
  // Made from the chat code, but the code can't be worked out from it.
  async line() {
    const code = state.safeCode;
    if (!code || !window.crypto?.subtle) return '';
    if (this.made.code !== code) {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('polybuzz-pc|' + code));
      this.made = { code, line: Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('') };
    }
    return this.made.line;
  },
  get onPC() { return serverAI.local && ['localhost', '127.0.0.1'].includes(location.hostname); },
  ask: (path, body) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) }).then(r => (r.ok ? r.json() : {})),

  // The PC app gets its line by itself, every time it's opened.
  async start() {
    await checkServerAI();
    if (this.onPC) {
      // The PC's own AI is the fast one, so an older choice for the cloud is changed once.
      if (!state.settings.pcFirst) { state.settings.pcFirst = 1; if (state.settings.aiEngine === 'cloud') delete state.settings.aiEngine; saveState(); syncEngineButtons(); }
      const line = await this.line();
      if (line) await this.ask('/api/pc/link', { line });
    }
    this.warm();
    this.show();
  },

  // The AI takes a few seconds to load on the PC, so that starts when the app is opened, not with your first message.
  warmed: 0,
  async warm() {
    if (document.hidden || Date.now() - this.warmed < 4 * 60000) return;
    this.warmed = Date.now();
    await this.ask('/api/warm', { engine: aiEngine(), pc: await this.line() || undefined }).catch(() => { this.warmed = 0; });
  },

  async show(change) {
    const box = document.getElementById('pc-link'), text = document.getElementById('pc-link-status'), toggle = document.getElementById('pc-link-row');
    if (!box) return;
    clearTimeout(this.timer);
    await checkServerAI();
    const line = await this.line(), code = line ? safe.show(state.safeCode) : '';
    toggle.hidden = !this.onPC;
    if (!line) { text.textContent = 'This needs your chat code. Turn on "Keep a locked copy online" below.'; return; }
    try {
      if (this.onPC) {
        const st = await this.ask('/api/pc/link', { line, ...change });
        document.getElementById('pc-link-toggle').checked = !!st.on;
        const ago = st.phoneAt ? (Date.now() - st.phoneAt) / 60000 : -1;
        text.textContent = !st.on ? 'Off. Your phone uses the cloud AI.'
          : !st.up ? 'Connecting…'
          : st.why === 'photo' ? 'Taking a photo right now. Your phone uses the cloud AI until it is done.'
          : st.why === 'game' ? 'Taking a break: a game or another app needs the graphics card. Your phone uses the cloud AI until it is free.'
          : ago < 0 ? 'Ready. On your phone, open PolyBuzz > Settings, find "Your chats are kept safe" and type its chat code into this PC below ("Get chats from another PolyBuzz"). Then this PC answers your phone.'
          : `Working. Your phone was here ${ago < 2 ? 'just now' : ago < 90 ? Math.round(ago) + ' minutes ago' : ago < 2880 ? Math.round(ago / 60) + ' hours ago' : Math.round(ago / 1440) + ' days ago'}. Leave PolyBuzz running on this PC for fast replies.`;
      } else if (location.origin === OLD_SITE) {
        text.textContent = 'This only works at your main address. The link is below under "Your chats are kept safe".';
      } else {
        const st = await this.ask('/api/pc/status', { line });
        text.textContent = st.ready ? 'Connected: your PC answers in about a second.'
          : st.on && st.why === 'photo' ? 'Your PC is taking a photo, so the cloud AI answers for a minute.'
          : st.on && st.why === 'game' ? 'Your PC is busy with a game or another app, so the cloud AI answers for now.'
          : st.on ? 'Your PC is getting ready.'
          : `Not connected, so the cloud AI answers. For replies in about a second: open PolyBuzz on your PC, go to Settings, and type this code under "Get chats from another PolyBuzz": ${code}`;
      }
    } catch { text.textContent = 'Could not check your PC right now.'; }
    if (state.currentPage === 'settings') this.timer = setTimeout(() => this.show(), 8000);
  },
};
document.getElementById('pc-link-toggle')?.addEventListener('change', e => pcLink.show({ on: e.target.checked }));
document.addEventListener('visibilitychange', () => { if (safe.ready) pcLink.warm(); });
