// Restyles every character photo: more white and blonde women (where the character's
// name/story doesn't fix her ethnicity), and hot, role-based glamour photo prompts.
// Usage: node restyle-photos.js APP_JS OUT_MANIFEST [--write]
// Without --write it only prints stats. Photos stay non-nude; everyone is an adult (22+ in the prompt).
const fs = require('fs');
const crypto = require('crypto');
const [APP, OUT, flag] = process.argv.slice(2);
const src = fs.readFileSync(APP, 'utf8');
const s = src.indexOf('const CHARACTERS');
const aStart = src.indexOf('[', s);
const aEnd = src.indexOf('\n];', s) + 2;
const C = eval(src.slice(aStart, aEnd));
const h = (x) => parseInt(crypto.createHash('md5').update(x).digest('hex').slice(0, 8), 16);
const pick = (arr, key) => arr[h(key) % arr.length];

const WHITE = ['American', 'Scandinavian', 'Swedish', 'Russian', 'Ukrainian', 'German', 'British', 'Irish', 'French', 'Italian', 'Polish', 'Czech', 'Dutch', 'Australian', 'Canadian', 'Norwegian'];
const WHITE_RE = /^(Caucasian|American|Scandinavian|Swedish|Russian|Ukrainian|German|British|Irish|French|Italian|Polish|Czech|Dutch|Australian|Canadian|Norwegian|Greek)$/;
const BLONDE = ['long platinum blonde hair', 'long golden blonde waves', 'honey blonde hair', 'sleek straight blonde hair', 'strawberry blonde hair', 'blonde hair in loose curls', 'long beachy blonde hair', 'icy blonde hair in soft waves', 'dirty blonde hair', 'long blonde hair in a high ponytail'];
const OTHER_HAIR = ['long chestnut brown hair', 'long wavy brunette hair', 'copper red hair', 'sleek jet black hair', 'dark brown hair in soft waves', 'auburn hair', 'long dark hair'];
const EYES = ['blue', 'bright blue', 'green', 'hazel', 'grey', 'brown', 'ice-blue'];

// Ethnicity named in the character's own name or story wins (and fixes mismatched looks).
const ETH_TEXT = [
  [/\b(japan|tokyo|osaka|kyoto|geisha|kitsune|samurai|ninja)/i, 'Japanese'], [/\b(korea|seoul|k-?pop)/i, 'Korean'], [/\b(chinese|china|beijing|shanghai)/i, 'Chinese'],
  [/\bmexic/i, 'Mexican'], [/\b(latina|latino)/i, 'Latina'], [/\bbrazil/i, 'Brazilian'], [/\bcolombia/i, 'Colombian'], [/\b(puerto ric|cuban)/i, 'Latina'],
  [/\b(indian|desi|india\b)/i, 'Indian'], [/\b(arab|egypt|persian|turkish)/i, 'Middle Eastern'], [/\b(african|nigeria|jamaica|ebony|black woman)/i, 'Black'],
  [/\bfilipin/i, 'Filipina'], [/\bthai\b/i, 'Thai'], [/\bvietnam/i, 'Vietnamese'], [/\b(hawai|polynes|samoan)/i, 'Polynesian'], [/\basian\b/i, 'East Asian'],
];
const LOCK_TEXT = new RegExp(ETH_TEXT.map(([re]) => re.source).join('|'), 'i');
const LOCK_LAST = new Set('Sato Kim Nakamura Chen Park Tanaka Okafor Haddad Yilmaz Castillo Reyes Silva Delgado Mendes Navarro Ortega Vega Alvarez Ferreira Ibarra Ortiz Ramos Valdez Zamora Cruz Rivera Costa'.split(' '));
// First names that clearly point to an ethnicity (checked on every word of the name, e.g. "Maid Sakura").
const ETH_NAME = [
  [/^(yuki|sakura|hana|aiko|rin|yui|akane|hinata|mika|ayaka|emi|haruka|naomi-chan|kaori|misaki|nanami)$/i, 'Japanese'],
  [/^(ji-\w+|min-\w+|soo-\w+|seo-\w+|hye-\w+|eun-\w+|jiwoo|minji|seoyeon)$/i, 'Korean'], [/^(mei|lin|xiao|ling)$/i, 'Chinese'],
  [/^(priya|ananya|anjali|kavya)$/i, 'Indian'], [/^(aisha|fatima|leila|layla|zara|yasmin)$/i, 'Middle Eastern'],
  [/^(amara|nia|imani|keisha|aaliyah)$/i, 'Black'], [/^(kaia|malia|leilani)$/i, 'Polynesian'],
];
const FANTASY = /elf|demon|succubus|fox|bunny|mermaid|alien|dragon|angel|vampire|goth|tattoo|viking|samurai|two women/i;

// Hot, role-matched outfits (always clothed) and settings. First match wins.
const OUTFITS = [
  [/nurse/i, 'a skimpy, skin-tight white nurse mini dress unzipped deep to show her lace bra and lots of cleavage, white thigh-high stockings and a little nurse cap', 'a softly lit private hospital room'],
  [/step-?sister|sister/i, 'a tiny lace bralette and very short cheeky shorts that show off her legs and midriff', 'a cozy bedroom with fairy lights'],
  [/step-?mom|stepmother|mom|mother|milf|aunt/i, 'a black satin bra and panties with lace trim under a short silk robe falling open off her shoulders', 'a luxurious bedroom in warm evening light'],
  [/maid/i, 'a very short, low-cut French maid outfit with lace trim, stockings and garters', 'a luxurious mansion hallway'],
  [/teacher|professor|tutor|librarian/i, 'a white blouse unbuttoned over a black satin bra and a tight mini pencil skirt, with stylish glasses', 'an empty lecture hall after hours'],
  [/secretary|boss|ceo|office|lawyer|assistant|coworker|colleague|real estate|manager|receptionist/i, 'an unbuttoned white shirt that shows her lace bra, a tight mini skirt and black stockings', 'a modern glass office at night'],
  [/trainer|gym|fitness|yoga|athlete|mma|fighter|boxer|cheer|dancer|ballerina/i, 'a tiny sports bra and booty shorts that show off her toned body', 'a modern gym'],
  [/beach|surf|lifeguard|swim|pool|yacht|island|tropical/i, 'a tiny string bikini', 'a sunny tropical beach'],
  [/bartender|club|stripper|casino|nightlife|singer|waitress|party|bar\b/i, 'a skimpy sequin mini dress with a plunging neckline and a bare back', 'a neon-lit club at night'],
  [/succubus|demon|devil|vampire|witch|goth/i, 'a black satin corset, a choker and fishnet stockings', 'a dark gothic bedroom lit by red candles'],
  [/police|cop|officer|soldier|military|detective|bodyguard|spy|assassin|agent/i, 'a tight uniform shirt unbuttoned to show her black bra, tiny shorts and a duty belt', 'a moody city street at night'],
  [/doctor|dentist|scientist|vet|surgeon|therapist/i, 'an open white coat over a black satin bra and a tight mini skirt', 'a sleek modern clinic'],
  [/elf|fairy|princess|queen|knight|warrior|viking|ranger|mermaid|fox|bunny|dragon|angel|alien/i, 'a skimpy, revealing fantasy outfit that shows lots of skin', 'an enchanted, cinematic fantasy setting'],
  [/girlfriend|wife|roommate|neighbou?r|\bex\b|ex-|best friend|crush|date|fianc|bride|housewife/i, 'a matching satin bra and panties set with lace trim', 'a sunlit bedroom with white sheets'],
  [/model|influencer|celebrity|actress|famous|rich|heiress|socialite/i, 'a plunging satin designer gown with a thigh-high slit', 'a luxury penthouse with city lights'],
  [/college|student|classmate|campus/i, 'a tight crop top and low-rise jeans that show off her midriff', 'a stylish apartment'],
  [/gamer|streamer|cosplay|nerd/i, 'a tiny cropped top, short shorts and thigh-high socks', 'a gaming room glowing with RGB lights'],
  [/biker|rocker|punk|guitar|mechanic|tomboy/i, 'a leather bra top and tight leather pants', 'a gritty garage at dusk'],
];
const MOOD = [
  [/Shy/, 'a shy, blushing smile'], [/Cold/, 'a cool, intense stare'], [/Dominant/, 'a commanding, confident gaze'],
  [/Tsundere/, 'a pouty, annoyed-but-flirty look'], [/Yandere/, 'an intense, obsessive smile'], [/Naughty/, 'a naughty, teasing smile while biting her lower lip'],
  [/Flirtatious/, 'a flirty look and a playful smirk'], [/Caring|Sweet/, 'a warm, inviting smile'], [/Funny/, 'a cheeky grin'],
];
const POSES = ['leaning toward the camera', 'looking back over her shoulder at the camera', 'running one hand through her hair', 'leaning against the wall with her back arched', 'sitting on the edge of a bed', 'standing with her hand on her hip', 'lying on her side on a bed', 'kneeling on a bed'];

const fixMale = C.find((c) => c.id === 'pb-10-stepbrothers-YyK9E');
if (fixMale) Object.assign(fixMale, {
  name: 'Mafia Stepsister', tags: ['Dominant', 'Naughty', 'Family'],
  description: "Your mom married a billionaire mafia boss, and his gorgeous daughter, your new stepsister, runs half his business and has her eyes on you.",
  greeting: "*She leans in the doorway of your new room, twirling a gold lighter.* So you're the new stepbrother. Daddy says I have to be nice to you... lucky for you, I'm feeling nice tonight.",
});
const stats = { white: 0, blonde: 0, changed: 0, locked: 0 };
const manifest = [];
for (const c of C) {
  const text = `${c.name} ${c.description}`;
  const last = c.name.split(' ').slice(-1)[0];
  const m = c.look.match(/^(\d+)-year-old (.+?) woman,\s*(.+)$/);
  const age = Number((c.look.match(/(\d+)-year-old/) || [])[1]) || 26;
  const named = ETH_TEXT.find(([re]) => re.test(text)) || ETH_NAME.find(([re]) => c.name.split(/\s+/).some((w) => re.test(w)));
  const locked = c.id.startsWith('hot-') || FANTASY.test(c.look) || !!named || LOCK_LAST.has(last);
  let eth = m ? m[2] : null;
  if (named && m && eth !== named[1]) { c.look = `${age}-year-old ${named[1]} woman, ${m[3]}`; stats.fixed = (stats.fixed || 0) + 1; }
  if (!locked) {
    const r = h(c.id + ':eth') % 100;
    if (r < 65 || !eth) eth = pick(WHITE, c.id + ':w');
    const white = WHITE_RE.test(eth);
    const hair = white && h(c.id + ':hair') % 100 < 58 ? pick(BLONDE, c.id + ':b') : pick(OTHER_HAIR, c.id + ':o');
    c.look = `${age}-year-old ${eth} woman, ${hair}, ${pick(EYES, c.id + ':e')} eyes`;
    stats.changed++;
  } else stats.locked++;
  const lm = c.look.match(/^\d+-year-old (.+?) woman/);
  if (lm && WHITE_RE.test(lm[1])) stats.white++;
  if (/blond/i.test(c.look)) stats.blonde++;

  // Prompt: natural-language description works best with Z-Image.
  const role = `${c.name} ${c.description} ${(c.tags || []).join(' ')}`;
  const [, outfit, place] = OUTFITS.find(([re]) => re.test(role)) || [null, 'a skin-tight, barely-there mini dress with a deep plunging neckline', 'a stylish apartment in warm golden-hour light'];
  const mood = (MOOD.find(([re]) => re.test((c.tags || []).join(' '))) || [null, pick(['a seductive smile', 'a sultry gaze', 'a teasing smile'], c.id + ':m')])[1];
  const pAge = Math.max(age, 25);
  const who = /two women/i.test(c.look)
    ? 'two stunning, gorgeous adult women in their twenties posing together'
    : `a stunning, gorgeous ${c.look.replace(/^\d+-year-old/, `${pAge}-year-old`).replace(/\b(cute|young|little|petite|girl)\b/gi, '').replace(/\s+,/g, ',').replace(/\s{2,}/g, ' ')}`;
  const prompt = `A real photograph of ${who}. She is wearing ${outfit}, ${pick(POSES, c.id + ':p')}, in ${place}, with ${mood}. She is clearly a grown woman with mature adult facial features, very sexy and seductive, with a curvy figure, lots of cleavage and long legs, flawless glowing skin with natural texture and pores, full glossy lips and glamorous makeup. Professional lingerie and glamour photography shot on a Canon EOS R5 with an 85mm lens at f/1.8, medium shot from the hips up, soft cinematic lighting, shallow depth of field, sharp focus on her eyes, ultra realistic.`;
  manifest.push({ file: c.image.replace('/portraits/', ''), prompt, seed: h(c.id + ':v2') });
}
console.log(stats, 'of', C.length);
console.log(manifest.filter((x) => /nurse|sister/.test(x.file)).slice(0, 3).map((x) => x.prompt).join('\n\n'));
if (flag === '--write') {
  // Keep app.js's one-line-per-character style so the diff stays readable.
  const fmt = (c) => '{ ' + Object.entries(c).map(([k, v]) => k + ': ' + (Array.isArray(v) ? '[' + v.map((x) => JSON.stringify(x)).join(',') + ']' : JSON.stringify(v))).join(', ') + ' }';
  const out = src.slice(0, aStart) + '[\n' + C.map((c) => '  ' + fmt(c)).join(',\n') + '\n]' + src.slice(aEnd);
  fs.writeFileSync(APP, out);
  fs.writeFileSync(OUT, JSON.stringify(manifest, null, 1));
  console.log('written');
}
