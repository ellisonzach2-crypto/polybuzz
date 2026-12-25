// Builds public/old-characters.json: every character that was ever in the app but isn't anymore.
// Chats with them are still saved on people's devices, and the app needs a name to show them. Run: node tools/old-characters/build.js
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', '..');
const git = (cmd) => execSync(`git ${cmd}`, { cwd: root, maxBuffer: 3e8 }).toString();
const read = (text) => {
  const t = text.replace(/\r\n/g, '\n'), a = t.indexOf('const CHARACTERS = [');
  return eval(`[${t.slice(a + 20, t.indexOf('\n];', a))}]`);
};
// These can be read but not continued: anyone who might not be an adult, and family.
const READ_ONLY = /school|stud(?:y|ies|ent)|teen|class(?:mate|room)?\b|\bmom|mother|\bmum\b|sister|brother|\bbro\b|\bdad|father|daughter|\bson\b|cousin|\btwin|\baunt|uncle|niece|nephew|\bkid|child|\bboy\b|\bgirl\b|young|bull(?:y|ies)|prom\b|campus|college|adopt|famil|orphan|loli|shota|baby|\b1[0-7]\b|little|teacher|tutor|omega|sibling|parent|guardian|minor\b|diary|crush/i;
const all = new Map();
for (const rev of git('log --reverse --format=%h -- public/app.js').trim().split('\n')) for (const c of read(git(`show ${rev}:public/app.js`))) all.set(c.id, c);
const now = new Set(read(fs.readFileSync(path.join(root, 'public/app.js'), 'utf8')).map((c) => c.id));
const out = {};
for (const [id, c] of all) {
  if (now.has(id)) continue;
  const story = [c.name, c.description, c.scenario, c.greeting, (c.tags || []).join(' '), id.replace(/-/g, ' ')].join('\n');
  const name = String(c.name).trim().slice(0, 60);
  out[id] = READ_ONLY.test(story) ? [name] : [name, String(c.description || '').trim().slice(0, 200), c.gender || ''];
}
fs.writeFileSync(path.join(root, 'public/old-characters.json'), JSON.stringify(out));
const ids = Object.keys(out);
console.log(`${ids.length} old characters, ${ids.filter((id) => out[id].length > 1).length} can still be chatted with, odd ids: ${ids.filter((id) => !/^[\w-]+$/.test(id)).length}`);
