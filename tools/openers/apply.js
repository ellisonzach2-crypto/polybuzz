// Gives every built-in character her own opening message (and fixes broken stories) in public/app.js.
// Usage: node tools/openers/apply.js [old-app.js]   (with old-app.js: also restores `look` from that file,
// so chat photos describe the woman in the portrait that is live right now)
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '../../public/app.js');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
const roster = (src) => { const s = src.indexOf('const CHARACTERS'); return eval(src.slice(src.indexOf('[', s), src.indexOf('\n];', s) + 2)); };

const own = {}; // id -> { greeting, description, name }
for (const line of [...read('originals.txt'), ...read('themed.txt')]) {
  const m = line.match(/^(\S+) (::|>>|##) (.+)$/);
  if (!m) throw new Error('bad line: ' + line.slice(0, 80));
  (own[m[1]] = own[m[1]] || {})[{ '::': 'greeting', '>>': 'description', '##': 'name' }[m[2]]] = m[3].trim();
}
const table = (f) => read(f).map((l) => { const [key, ...lines] = l.split(' | ').map((x) => x.trim()); return { key, lines, uses: 0 }; });
const scenes = table('scenes.txt'), moods = table('moods.txt'), hotScenes = table('hot-scenes.txt'), hotMoods = table('hot-moods.txt');

let src = fs.readFileSync(APP, 'utf8');
const old = process.argv[2] ? new Map(roster(fs.readFileSync(process.argv[2], 'utf8')).map((c) => [c.id, c])) : null;
const seen = new Set();
const missing = [];
const tidy = (d) => d.replace(/\bdoesnt\b/g, "doesn't").replace(/\bwont\b/g, "won't").replace(/\bdont\b/g, "don't").replace(/\s*~+\s*$/, '');

for (const c of roster(src)) {
  const next = { ...c, ...(own[c.id] || {}) };
  next.description = tidy(next.description);
  if (old?.get(c.id)?.look) next.look = old.get(c.id).look;
  if (/^(rx|hot)-/.test(c.id)) {
    const [S, M] = c.id.startsWith('rx-') ? [scenes, moods] : [hotScenes, hotMoods];
    const [premise, mood] = c.description.replace(/^Your (mom's )?(\d+-year-old )?/, (_, m) => (m && c.id.startsWith('rx-') ? m : '')).split(' — ');
    // Longest match wins, so "stepmom" never picks up "mom's best friend".
    const s = S.filter((x) => premise.startsWith(x.key)).sort((a, b) => b.key.length - a.key.length)[0];
    const m = M.find((x) => mood && mood.startsWith(x.key));
    if (!s || !m) { missing.push(`${c.id}: ${premise} / ${mood}`); continue; }
    let greeting = '';
    for (let i = 0; i < s.lines.length * m.lines.length; i++) {
      const g = `${s.lines[(s.uses + i) % s.lines.length]} ${m.lines[(m.uses + Math.floor(i / s.lines.length)) % m.lines.length]}`;
      if (!seen.has(g)) { greeting = g; break; }
    }
    if (!greeting) { missing.push(`${c.id}: ran out of combinations`); continue; }
    seen.add(greeting);
    s.uses++; m.uses++;
    next.greeting = greeting.replace(/\{N\}/g, c.name.split(' ')[0]);
  } else if (!own[c.id]?.greeting) { missing.push(`${c.id}: no opener`); continue; }
  const at = src.indexOf(`id: ${JSON.stringify(c.id)}`);
  const end = src.indexOf('\n', at);
  let line = src.slice(at, end);
  for (const k of ['name', 'description', 'look', 'greeting']) {
    if (next[k] === c[k]) continue;
    const from = `${k}: ${JSON.stringify(c[k])}`;
    if (!line.includes(from)) { missing.push(`${c.id}: can't find ${k}`); continue; }
    line = line.replace(from, () => `${k}: ${JSON.stringify(next[k])}`);
  }
  src = src.slice(0, at) + line + src.slice(end);
}
if (missing.length) { console.error(missing.join('\n')); process.exit(1); }
fs.writeFileSync(APP, src);
const all = roster(src);
console.log(`${all.length} characters, ${new Set(all.map((c) => c.greeting)).size} different openers`);
