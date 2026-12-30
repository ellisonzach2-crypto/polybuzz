// Writes the list of photos to make: every character as a real person in an ordinary phone photo.
// Looks (age, hair, eyes) come from app.js, so the photo, the chat and the photos she sends all show the same woman.
// Clothes are normal and closed, everyone is clearly a grown adult (27 or older in the photo).
// Usage: node tools/photos/real-photos.js OUT_MANIFEST [id,id,...]
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const src = fs.readFileSync(path.join(__dirname, '../../public/app.js'), 'utf8'), at = src.indexOf('const CHARACTERS');
const all = eval(src.slice(src.indexOf('[', at), src.indexOf('\n];', at) + 2));
const h = (x) => parseInt(crypto.createHash('md5').update(x).digest('hex').slice(0, 8), 16);
const pick = (list, key) => list[h(key) % list.length];

const FACE = ['high cheekbones and full lips', 'a strong jaw and thick natural eyebrows', 'dimples and a small gap between her front teeth', 'big almond-shaped eyes and a tiny scar on her eyebrow', 'a long elegant face and arched brows', 'a soft oval face with a small mole on her cheek', 'a wide bright smile with faint laugh lines', 'deep-set eyes and a proud straight nose', 'round cheeks and deep dimples', 'a heart-shaped face and a tiny mole above her lip', 'a square face and straight dark brows', 'freckles across her nose and cheeks', 'full lips and a soft wide nose', 'big expressive eyes and a slightly crooked smile', 'a pointed chin and a small nose stud', 'a small bump on her nose and sharp cheekbones'];
const SKIN = ['black winged eyeliner and rose lipstick', 'deep red lipstick and mascara', 'smoky eye makeup and glossy lips', 'glowing skin, long lashes and pink lip gloss', 'bronze eyeshadow and a berry lipstick', 'light makeup, lots of mascara and a little blush', 'smudged black eyeliner and plum lipstick', 'soft brown eyeshadow and red-brown lipstick'];
const BUILD = ['a slim build', 'an average build', 'a curvy build', 'an athletic build', 'a soft, full figure', 'broad shoulders', 'a petite adult build'];
const MOOD = ['a flirty smirk', 'a slow confident smile', 'a raised eyebrow and a cheeky grin', 'laughing, with her eyes sparkling', 'a cool, teasing look straight into the lens', 'a playful smile over her shoulder', 'a bold look, chin up', 'a warm, slightly wicked smile', 'biting back a grin', 'a daring look and a half smile'];
const SHOT = [
  ['A selfie she took with the front camera at arm\u2019s length, slightly tilted, her face a bit too close to the lens', 'soft window light from one side'],
  ['A photo a friend took of her across a table with an iPhone', 'warm indoor light, a bit too dark'],
  ['A candid snapshot taken by a friend, not quite centered', 'flat grey daylight'],
  ['A phone photo taken at night with the flash on', 'hard direct flash, dark background'],
  ['A selfie sitting in a parked car with the seat belt on', 'daylight through the windshield'],
  ['A slightly blurry phone photo from a friend\u2019s camera roll', 'yellow lamp light'],
  ['A photo taken on an older iPhone, a little grainy', 'late afternoon sun in her face, making her squint a little'],
  ['A video call screenshot style photo from a laptop on a desk, without any interface', 'cold light from a screen and one lamp'],
];
const ROLES = [
  [/nurse/i, ['navy blue scrubs with an ID badge', 'light green scrubs and a grey cardigan', 'burgundy scrubs with a pen in the pocket'], ['in a hospital break room with a vending machine', 'in a hospital corridor', 'at a nurses\u2019 station full of papers']],
  [/doctor|dentist|surgeon|\bvet\b|\bdr\b|scientist|therapist/i, ['a white coat over a blue shirt', 'a white coat over a black turtleneck', 'dark green scrubs'], ['in a small messy office', 'in an exam room', 'in a lab with shelves of boxes']],
  [/maid|housekeeper/i, ['a plain black housekeeper dress with a white apron', 'a grey maid uniform with a white collar'], ['in a hallway with a linen cart', 'in an old kitchen', 'by a tall window in a big house']],
  [/teacher|professor|tutor|librarian/i, ['a mustard cardigan over a white blouse', 'a checked shirt and glasses', 'a green knit sweater and reading glasses'], ['in front of a whiteboard in a lecture room', 'between library shelves', 'at a desk full of papers']],
  [/police|\bcop\b|officer|detective|warden|prison|guard|soldier|military|bodyguard|spy|assassin|agent|sniper|hitwoman|mercenary/i, ['a dark navy uniform shirt', 'a worn black leather jacket over a grey t-shirt', 'a black field jacket and a hoodie'], ['next to a parked car at night', 'in a stairwell', 'in a small office with files', 'on a rainy street']],
  [/secretary|boss|\bceo\b|office|lawyer|assistant|coworker|colleague|manager|receptionist|real estate|business/i, ['a grey blazer over a white t-shirt', 'a light blue button-up shirt', 'a black turtleneck and a blazer'], ['at an office desk with cables and a coffee cup', 'in an office kitchen', 'in an elevator', 'in a meeting room']],
  [/trainer|gym|fitness|yoga|athlete|\bmma\b|fighter|boxer|cheerleader|dancer|ballerina|wrestl/i, ['a loose grey training t-shirt', 'a black hoodie with sweat at the collar', 'a blue workout tank top and a towel around her neck'], ['in a busy gym', 'on a bench in a locker room corridor', 'in a dance studio', 'in a boxing gym']],
  [/chef|bak(?:er|ery)|barista|pastr|\bcook|caf[e\u00e9]|pizza|delivery|waitress|bartender/i, ['a black apron over a white t-shirt', 'a chef jacket with small stains', 'a striped shirt with rolled-up sleeves and an apron'], ['behind a caf\u00e9 counter', 'in a restaurant kitchen', 'behind a bar with bottles']],
  [/pilot|flight attendant|stewardess|airline/i, ['a navy airline uniform with a neck scarf', 'a white pilot shirt with a dark tie'], ['in an airplane aisle', 'at an airport gate']],
  [/biker|rocker|punk|guitar|mechanic|tattoo|goth|metal|emo\b/i, ['a leather jacket over a band t-shirt', 'a black hoodie and a silver chain', 'work overalls over a grey t-shirt'], ['in a cluttered garage', 'outside a small music bar at night', 'on a couch in a messy apartment']],
  [/cowgirl|ranch|country girl|\bfarm/i, ['a plaid flannel shirt and a worn cowboy hat', 'a denim jacket over a white t-shirt'], ['by a wooden fence with horses', 'in front of a barn', 'on a porch']],
  [/gamer|streamer|cosplay|nerd|hacker/i, ['an oversized hoodie and a headset around her neck', 'a faded t-shirt with a game print'], ['at a desk with two monitors', 'on a beanbag in a messy room']],
  [/model|influencer|celebrity|actress|famous|\brich\b|heiress|socialite|singer|idol|pop star/i, ['a black dress with a denim jacket over it', 'a cream coat over a black top', 'a green satin blouse'], ['in a hotel lobby', 'in the back of a taxi at night', 'backstage next to a rack of clothes', 'on a city balcony']],
  [/beach|surf|lifeguard|swim|yacht|island|tropical|sailor|mermaid/i, ['a linen shirt over a t-shirt', 'a yellow summer dress', 'a striped t-shirt and sunglasses on her head'], ['on a windy beach', 'on a boat dock', 'on a beach boardwalk']],
  [/\b(?:elf|fairy|princess|queen|empress|knight|warrior|viking|goddess|sorceress|witch|vampire|demon|succubus|devil|angel|dragon|alien|ghost|zombie|kitsune|fox|bunny|pirate|samurai|geisha|priestess|wolf|neko|cat girl)s?\b/i, null, ['at a costume party in a living room', 'outside a fantasy fair with tents behind her', 'backstage at a small theatre', 'on a street at night on Halloween', 'in front of an old stone wall']],
];
const CLOTHES = ['a black leather jacket over a fitted black top', 'an emerald satin blouse', 'a fitted red knit dress with long sleeves', 'a black turtleneck and gold hoop earrings', 'a cropped denim jacket over a white top and layered necklaces', 'a wine-red velvet dress with long sleeves', 'a white silk shirt and a gold necklace', 'a fitted off-white sweater dress', 'a silver sequin party top under a black blazer', 'a royal blue satin dress with sleeves', 'a dark red leather jacket over a white t-shirt', 'a black dress with long sleeves and big earrings', 'a camel coat over a black dress', 'a hot pink blazer over a black top', 'a fitted striped top and a red silk scarf', 'a gold satin blouse', 'a black halter-neck top and a leather jacket on her shoulders', 'a burgundy blouse and a thin choker', 'a fitted olive jumpsuit with a belt', 'a burnt orange wrap dress'];
const PLACES = ['at a rooftop bar at dusk', 'in a hotel elevator with a mirror', 'at a caf\u00e9 table by the window', 'on a balcony with city lights', 'in the back of a taxi at night', 'at a party in a crowded living room', 'in front of her hallway mirror, ready to go out', 'at a dinner table in a small restaurant', 'in a cozy living room with a bookshelf', 'on a busy street at night with neon signs', 'in a kitchen at a house party', 'at a concert before the show starts', 'in a photo booth', 'on a sunny terrace with drinks on the table', 'leaning on a car in the evening sun', 'in a backyard with string lights'];
// What a fantasy character wears on her body (well-made costume pieces), and closed clothes that go with it.
const PIECES = [[/\belf\b|pointed ears/i, 'realistic pointed elf ears'], [/demon|succubus|devil|horns/i, 'small dark curved horns in her hair'], [/vampire|fangs/i, 'small pointed fangs in her smile and dark red eyeshadow'], [/\bangel\b|halo/i, 'large white feather wings on her back'], [/fairy/i, 'thin see-through fairy wings on her back and glitter on her cheekbones'], [/\bfox\b|kitsune/i, 'furry red fox ears on a headband'], [/bunny/i, 'white rabbit ears on a headband'], [/neko|cat girl|kitty/i, 'black cat ears on a headband'], [/dragon/i, 'small red horns and a few painted scales on her temples'], [/mermaid/i, 'shimmering painted scales on her temples and small shells in her wet hair'], [/queen|empress|princess/i, 'a thin gold crown'], [/pirate/i, 'a worn black pirate hat'], [/viking/i, 'thick braids and a line of blue face paint'], [/zombie/i, 'grey zombie makeup'], [/ghost/i, 'very pale makeup'], [/alien/i, 'silver face paint along her cheekbones'], [/samurai|geisha/i, 'a neat traditional hairstyle with a wooden hairpin'], [/\bwitch|sorceress/i, 'a black pointed hat'], [/wolf|werewolf/i, 'grey wolf ears on a headband']];
const FANTASY = ['a long-sleeved dark red velvet dress with a high neckline', 'a dark green wool cloak over a linen shirt', 'a long black dress with lace sleeves and a high collar', 'a quilted brown leather jacket with buckles', 'a deep blue robe with silver embroidery, closed at the neck', 'a cream medieval dress with long sleeves', 'a heavy fur-trimmed cape over a dark tunic'];
const REAL = 'An ordinary, unedited phone photo of a real person: natural skin with visible pores and a few tiny marks, some flyaway hairs, a slightly asymmetrical but strikingly beautiful face, slightly wrong white balance, normal clutter in the background, everything roughly in focus. She is gorgeous and charismatic. Her clothes fit well and stay closed up to the collarbone. No studio, no retouching, no beauty filter.';
const HARLEY = 'a grown woman\u2019s face with a defined jaw, sharp high cheekbones and faint smile lines around her mouth, her whole face and neck painted chalk white with matte white face paint, slightly worn so real skin texture shows through, blue-grey eyes, thick messy curls of bleached blonde hair in two high pigtails, one with faded pink ends and the other one with bright blue ends, dark roots, smudged hot pink eyeshadow around one eye and smudged bright blue eyeshadow around the other, a little of it running down her cheeks, black eyeliner, long lashes, glossy bold red lipstick, a stunning, striking face, a small black heart on her cheekbone';

// Who she is, the same words for her portrait and for every photo she sends.
function photoOf(c) {
  const text = `${c.name} ${c.description} ${(c.tags || []).join(' ')}`, look = String(c.look || ''), key = c.id;
  // Whole words only: "herself" is no elf.
  const role = ROLES.find(([re]) => new RegExp(`\\b(?:${re.source})`, 'i').test(`${c.name} ${c.description}`)) || [null, CLOTHES, PLACES];
  const [, age, rest = ''] = look.match(/^(\d+)-year-old (.*)$/) || [];
  const two = /^two women/i.test(look), years = Math.max(33, Number(age) || 35);
  const parts = rest.split(',').map((x) => x.trim()).filter(Boolean), who = /\bwoman$/.test(parts[0] || '') ? parts.shift() : 'woman';
  const piece = role[1] ? '' : (PIECES.find(([re]) => re.test(`${c.name} ${look}`)) || PIECES.find(([re]) => re.test(c.description)) || [])[1] || '';
  const robe = /kimono|samurai|geisha|kitsune|shrine/i.test(`${c.name} ${look}`) ? 'a dark patterned kimono, neatly closed' : pick(FANTASY, key + 'f');
  // Long one-piece descriptions ("beautiful elf woman pointed ears long silver hair forest princess") only give hair and eyes.
  const plain = parts.length === 1 && parts[0].split(' ').length > 5 ? (parts[0].match(/\b(?:long |short )?(?:black|brown|blonde|golden|red|silver|white|purple|pink) (?:hair|eyes)\b|\b(?:chinese|japanese|korean|asian|egyptian|arabian|nordic)\b/gi) || []).join(', ') : parts.join(', ');
  const [shot, light] = pick(SHOT, key + 'shot'), harley = key === 'new-harley-quinn';
  const clothes = harley ? 'a shiny satin bomber jacket, one half red and the other half blue, open over a fitted white crew-neck t-shirt with red sleeves and no print, a chunky gold collar necklace, a studded black and gold belt, a black and red fingerless glove and gold bangles' : role[1] ? pick(role[1], key + 'c') : robe;
  const place = harley ? 'on a rainy city street at night with red and blue neon signs behind her, one hand holding a wooden baseball bat that rests on her shoulder' : pick(role[2], key + 'p');
  const person = two ? `two different-looking women in their early thirties standing next to each other, one with dark hair and one with blonde hair` : `a ${years}-year-old ${who} with ${harley ? HARLEY : `${plain || 'brown hair'}, ${pick(FACE, key + 'face')}, ${pick(SKIN, key + 'skin')} and ${pick(BUILD, key + 'b')}${piece ? `. She has ${piece}` : ''}`}`;
  const prompt = `${harley ? 'A photo a friend took with an iPhone' : shot} of ${person}. ${two ? 'They are' : 'She is'} wearing ${clothes}, ${place}, ${harley ? 'a seductive, dangerous smirk straight into the lens, chin down, one eyebrow raised' : pick(MOOD, key + 'm')}. ${harley ? 'Red neon light from one side, blue neon light from the other side and a soft warm light on her face' : light[0].toUpperCase() + light.slice(1)}. Head and shoulders to waist in the frame, ${two ? 'their faces' : 'her face'} clearly visible. ${two ? 'Clearly grown women' : 'Clearly a grown woman with a mature adult face'}. ${REAL}`;
  return { person, prompt, clothes, seed: h(key + 'real1') };
}
module.exports = { photoOf, REAL };

if (require.main === module) {
  const [OUT, only] = process.argv.slice(2);
  const list = all.filter((c) => !only || only.split(',').includes(c.id)).map((c) => { const { prompt, seed } = photoOf(c); return { file: path.basename(c.image), prompt, seed }; });
  fs.writeFileSync(OUT, JSON.stringify(list, null, 1));
  console.log(`${list.length} photos, ${new Set(list.map((x) => x.prompt)).size} different`);
}
