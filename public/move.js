// ═══════════ TAKE YOUR CHATS ALONG ═══════════
// Phones save chats separately for every web address and every Home Screen icon. This carries everything from one to
// another with a short code: packed and encrypted here, kept on the server for 30 minutes at most, unpacked over there.
// The code is the key and never leaves your device, so the server can't read anything.
const MAIN_SITE = 'https://polybuzz-6m9p.onrender.com';
const OLD_SITE = 'https://polybuzz.onrender.com';

const moveChats = {
  hosts: [MAIN_SITE, OLD_SITE],
  letters: '23456789ABCDEFGHJKMNPQRSTUVWXYZ', // nothing that looks like something else
  busy: false,

  newCode() {
    let code = '';
    while (code.length < 10) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 248 && code.length < 10) code += this.letters[b % 31];
    return code;
  },

  async secrets(code) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('polybuzz-move'), iterations: 200000 }, base, 384));
    return {
      id: Array.from(bits.slice(0, 16), b => b.toString(16).padStart(2, '0')).join(''),
      key: await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']),
    };
  },

  through: (bytes, stream) => new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer().then(b => new Uint8Array(b)),

  async pack(data, key) {
    let bytes = new TextEncoder().encode(JSON.stringify(data)), zipped = 0;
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

  say(text) { document.getElementById('move-note').textContent = text; },

  // Runs one of the two buttons, with a clear message when something goes wrong.
  async doing(action) {
    if (this.busy) return;
    if (!crypto.subtle) { this.say('This needs the https:// site or the PC app.'); return; }
    this.busy = true;
    document.querySelectorAll('#move-send, #move-get').forEach(b => { b.disabled = true; });
    try { await action(); } catch (err) {
      console.warn('Moving chats:', err);
      this.say(navigator.onLine === false ? "You're offline. Try again when you're back." : "That didn't work. Nothing was lost, so just try again in a minute.");
    } finally {
      this.busy = false;
      document.querySelectorAll('#move-send, #move-get').forEach(b => { b.disabled = false; });
    }
  },

  send() {
    return this.doing(async () => {
      document.getElementById('move-code').hidden = true;
      const count = Object.values(state.chats).filter(list => list.some(m => m.role === 'user')).length + Object.keys(state.groupChats).length;
      if (!count && !state.customCharacters.length) { this.say('There are no chats in this PolyBuzz. Open the one that still has them and tap this button there.'); return; }
      this.say('Packing your chats…');
      const code = this.newCode(), { id, key } = await this.secrets(code);
      const data = await makeBackup();
      let box = await this.pack(data, key), without = '';
      if (box.size > 11e6) {
        box = await this.pack({ ...data, photos: {} }, key);
        without = ' The photos in them were too big and stay here.';
      }
      if (box.size > 11e6) { this.say('Your chats are too big for this. Use "Save a backup" and "Load a backup" below instead.'); return; }
      let ok = false;
      for (const host of this.hosts) {
        ok = await fetch(`${host}/api/move/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: box, signal: AbortSignal.timeout(90000) }).then(r => r.ok).catch(() => false);
        if (ok) break;
      }
      if (!ok) throw new Error('no server took it');
      const el = document.getElementById('move-code');
      el.textContent = `${code.slice(0, 5)}-${code.slice(5)}`;
      el.hidden = false;
      this.say(`Ready: ${count} chat${count === 1 ? '' : 's'}. Open the other PolyBuzz, go to Settings and type this code there within 30 minutes. Your chats stay here, too.${without}`);
    });
  },

  get(typed) {
    const code = typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 10) { this.say('The code has 10 letters and numbers. You get it with "Send my chats" in the PolyBuzz that has them.'); return Promise.resolve(); }
    return this.doing(async () => {
      this.say('Getting your chats…');
      const { id, key } = await this.secrets(code);
      let found = null, reached = 0;
      for (const host of this.hosts) {
        const res = await fetch(`${host}/api/move/${id}`, { signal: AbortSignal.timeout(90000) }).catch(() => null);
        if (res?.ok) { found = { host, box: await res.arrayBuffer() }; break; }
        if (res) reached++;
      }
      if (!found && !reached) throw new Error('no server reached');
      if (!found) { this.say('Nothing found for that code. Check it, or get a new one: a code works once and for 30 minutes.'); return; }
      const { chats, characters } = await mergeBackup(await this.unpack(found.box, key));
      fetch(`${found.host}/api/move/${id}`, { method: 'DELETE' }).catch(() => {});
      document.getElementById('move-typed').value = '';
      await showLoadedChats();
      this.say(chats || characters ? `Done: ${chats} chat${chats === 1 ? '' : 's'}${characters ? ` and ${characters} character${characters === 1 ? '' : 's'} you made` : ''} added. You'll find them under Messages.` : 'Everything from there is already here.');
    });
  },

  open() {
    navigateTo('settings');
    // The page itself appears after a short fade.
    setTimeout(() => document.getElementById('move-section').scrollIntoView(), 220);
  },
};

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('move-here').textContent = location.host;
  document.getElementById('move-old-site').hidden = location.origin !== OLD_SITE;
  document.getElementById('move-send').addEventListener('click', () => moveChats.send());
  document.getElementById('move-form').addEventListener('submit', e => { e.preventDefault(); moveChats.get(document.getElementById('move-typed').value); });
  document.getElementById('messages-move').addEventListener('click', () => moveChats.open());
});
