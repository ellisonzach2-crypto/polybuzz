// Gives every built-in character her own personality (`persona`) in public/app.js.
// Usage: node tools/personas/apply.js        Running it again gives the same result.
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '../../public/app.js');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
const roster = (src) => { const s = src.indexOf('const CHARACTERS'); return eval(src.slice(src.indexOf('[', s), src.indexOf('\n];', s) + 2)); };

const own = {};
for (const [file, prefix] of [['originals.txt', 'pb-'], ['themed.txt', 'new-']]) for (const line of read(file)) {
  const m = line.match(/^(\S+) :: (.+)$/);
  if (!m) throw new Error('bad line: ' + line.slice(0, 80));
  own[prefix + m[1]] = m[2].trim();
}
const parts = {}; let at = null;
for (const line of read('generated.txt')) {
  const h = line.match(/^\[(\w+)\]$/);
  if (h) { parts[at = h[1]] = []; continue; }
  const cells = line.split(' | ').map((x) => x.trim());
  if (at === 'voice' || at === 'job') parts[at].push({ key: cells[0], lines: cells.slice(1), uses: 0 }); else parts[at].push(...cells);
}
const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const pick = (list, id, salt) => list[hash(id + salt) % list.length];

const used = new Set(), missing = [];
function generated(c) {
  const [premise, mood = ''] = c.description.replace(/^Your (\d+-year-old )?/, '').split(' — ');
  const j = parts.job.filter((x) => premise.replace(/^mom's \d+-year-old best/, "mom's best").toLowerCase().includes(x.key.toLowerCase()))
    .sort((a, b) => premise.indexOf(a.key) - premise.indexOf(b.key) || b.key.length - a.key.length)[0];
  const v = parts.voice.find((x) => mood.startsWith(x.key));
  if (!j || !v) { missing.push(`${c.id}: ${premise} / ${mood}`); return ''; }
  const voice = v.lines[v.uses++ % v.lines.length];
  for (let i = 0; ; i++) {
    const quirk = pick(parts.quirk, c.id, 'q' + i), a = pick(parts.love, c.id, 'a' + i), b = pick(parts.love, c.id, 'b' + i);
    const hate = pick(parts.hate, c.id, 'h' + i), topic = pick(parts.topic, c.id, 't' + i);
    if (a === b || used.has(quirk + a + hate) || used.has(quirk + topic)) continue;
    used.add(quirk + a + hate).add(quirk + topic);
    return `${voice} ${j.lines[0]} She ${quirk}. Loves ${a} and ${b}, hates ${hate}. Brings up ${topic} when she trusts someone.`;
  }
}

let src = fs.readFileSync(APP, 'utf8');
for (const c of roster(src)) {
  const persona = own[c.id] || (/^(rx|hot)-/.test(c.id) ? generated(c) : c.persona);
  if (!persona) { missing.push(`${c.id}: no personality`); continue; }
  const from = src.indexOf(`id: ${JSON.stringify(c.id)}`), end = src.indexOf('\n', from);
  let line = src.slice(from, end);
  const text = `persona: ${JSON.stringify(persona)}`;
  line = c.persona ? line.replace(`persona: ${JSON.stringify(c.persona)}`, () => text) : line.replace(', greeting: ', () => `, ${text}, greeting: `);
  if (!line.includes(text)) { missing.push(`${c.id}: can't write it`); continue; }
  src = src.slice(0, from) + line + src.slice(end);
}
if (missing.length) { console.error(missing.slice(0, 40).join('\n'), '\n' + missing.length + ' problems'); process.exit(1); }
fs.writeFileSync(APP, src);
const all = roster(src);
console.log(`${all.length} characters, ${new Set(all.map((c) => c.persona)).size} different personalities, app.js ${(src.length / 1024).toFixed(0)} KB`);
