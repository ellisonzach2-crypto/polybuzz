// ═══════════ ABOUT YOU ═══════════
// Filled in once, known by every character. Saved with the chats and sent along with each message.
const ME_FIELDS = ['name', 'age', 'gender', 'looks', 'likes', 'life'];

// What goes to the server: only the fields that are filled in.
function aboutMe() {
  const me = Object.fromEntries(ME_FIELDS.map(f => [f, String(state.me?.[f] || '').trim()]).filter(([, v]) => v));
  return Object.keys(me).length ? me : undefined;
}

function syncAboutMe() {
  for (const f of ME_FIELDS) { const el = document.getElementById(`me-${f}`); if (el && el !== document.activeElement) el.value = state.me?.[f] || ''; }
}

document.addEventListener('DOMContentLoaded', () => {
  const note = document.getElementById('me-note');
  let timer;
  for (const f of ME_FIELDS) {
    const el = document.getElementById(`me-${f}`);
    el?.addEventListener('input', () => {
      if (f === 'age' && el.value && !(Number(el.value) >= 18)) {
        note.textContent = el.value.length > 1 ? 'PolyBuzz is only for people who are 18 or older.' : '';
        return;
      }
      state.me = { ...(state.me || {}), [f]: el.value };
      note.textContent = '';
      clearTimeout(timer);
      timer = setTimeout(() => { saveState(); note.textContent = 'Saved. Every character knows this from your next message on.'; }, 500);
    });
  }
});
