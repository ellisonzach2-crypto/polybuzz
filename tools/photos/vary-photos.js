// Gives every character photo its own real-looking phone photo: outfit (with a real color), place, camera style,
// framing, pose, expression, hairstyle, face detail, makeup and body type.
// Only a couple of characters per tag get sexy outfits; everyone else wears normal, fitted clothes.
// Usage: node vary-photos.js APP_JS OUT_MANIFEST [--write]
// --write also updates each character's `look` (hair style + face detail) so chat selfies match.
// Photos stay non-nude (opaque, colored clothing) and everyone is a grown woman (25+ in the prompt).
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

// Role groups: [match, outfits, places]. Outfits cycle within a group so neighbours never match.
const ROLES = [
  ['nurse', /nurse/i, [
    'a tight white nurse mini dress with a deep zip-front neckline, white stockings and a nurse cap',
    'a fitted pink scrub top knotted under her chest and tiny matching scrub shorts',
    'a navy blue nurse dress unbuttoned low over a black bra',
    'a red-and-white retro nurse mini dress with a sweetheart neckline and a little nurse cap',
    'light blue scrubs with the top unzipped low over a white sports bra and a stethoscope around her neck',
    'a glossy black latex nurse mini dress with a red cross and a nurse cap',
    'a fitted teal scrub dress with a plunging neckline and a stethoscope around her neck',
    'a white nurse corset mini dress with garters and white stockings',
  ], ['in a softly lit private hospital room', 'at a quiet nurses’ station at night', 'in a doctor’s office next to an exam bed', 'in a bright modern hospital corridor', 'in a dim on-call room lit by a desk lamp']],
  ['sister', /step-?sister|sister/i, [
    'a pink crop top and low-rise grey sweatpants',
    'a tiny white tank top and red cheeky shorts',
    'a lilac satin cami and shorts pajama set',
    'a black sports bra and tight leggings',
    'a yellow string bikini',
    'a denim mini skirt and a tight band tee knotted at the waist',
    'a baby blue satin bralette and matching lounge shorts',
    'a tight black mini dress, dressed up for a party',
    'a cropped white zip hoodie unzipped low over a pink bra, with tiny shorts',
  ], ['in her bedroom with string lights', 'on the living room couch at night, lit by the TV', 'in the kitchen late at night by the open fridge light', 'by the backyard pool on a hot day', 'leaning in a hallway doorway at night', 'in a bathroom doorway with steam behind her', 'on a sunny apartment balcony', 'in the back seat of a car at night']],
  ['mom', /step-?mom|stepmother|\bmom\b|mother|milf|aunt|housewife/i, [
    'a red satin slip dress with thin straps',
    'an emerald silk robe loosely tied over a matching satin bra',
    'a black satin bodysuit with a plunging neckline',
    'a tight white tank top and black yoga pants',
    'a burgundy wrap dress with a deep V neckline',
    'a cream knit sweater slipping off one shoulder and tiny denim shorts',
    'a leopard-print bodycon dress',
    'a navy one-piece swimsuit with a plunging neckline',
    'a fitted black cocktail dress with a thigh-high slit',
    'a champagne satin bra and high-waisted panties under an open silk kimono',
  ], ['leaning on a marble kitchen island in the morning sun', 'on a velvet couch by a crackling fireplace', 'by a sparkling backyard pool in the afternoon sun', 'in a luxurious bedroom in warm evening lamplight', 'in a walk-in closet full of designer clothes', 'in a marble bathroom with soft vanity lights', 'on the sunny balcony of a suburban mansion', 'in an elegant living room at dusk']],
  ['maid', /maid/i, [
    'a classic black-and-white French maid mini dress with a frilly apron, stockings and garters',
    'a burgundy satin maid dress with a low neckline and a white apron',
    'a black latex maid mini dress with a frilly white apron',
    'a short navy maid dress with puff sleeves and white thigh-high stockings',
    'a black corset maid outfit with a white lace headband',
  ], ['in a grand mansion hallway', 'in a luxurious private library', 'in a sunlit marble foyer', 'in an elegant dining room under a chandelier']],
  ['teacher', /teacher|professor|tutor|librarian/i, [
    'a white silk blouse unbuttoned over a black bra, a tight pencil skirt and glasses',
    'a fitted red sweater dress and black-rimmed glasses',
    'a tight grey pencil dress with a deep neckline and glasses',
    'a cream blouse tucked into a high-waisted leather mini skirt',
    'a navy wrap top and a tight black mini skirt, with glasses',
  ], ['in an empty lecture hall after hours', 'sitting on a desk in an empty lecture room at sunset', 'between tall bookshelves in a quiet library', 'in a cozy home office']],
  ['office', /secretary|boss|ceo|office|lawyer|assistant|coworker|colleague|real estate|manager|receptionist/i, [
    'an unbuttoned white shirt showing her black bra, a tight mini skirt and stockings',
    'a fitted black blazer over a red satin bra and a tight pencil skirt',
    'a tight emerald bodycon work dress',
    'a silk camisole and high-waisted wide-leg trousers',
    'a deep red wrap dress',
    'a light blue shirt unbuttoned low and a tight black skirt',
  ], ['in a modern glass office at night with city lights', 'in a corner office with floor-to-ceiling windows', 'in a sleek mirrored elevator', 'in a boardroom after hours', 'on the rooftop terrace of an office tower at sunset']],
  ['gym', /trainer|gym|fitness|yoga|athlete|mma|fighter|boxer|cheer|dancer|ballerina/i, [
    'a tiny neon pink sports bra and black booty shorts',
    'a matching sage green sports bra and leggings set',
    'a black sports bra and grey cycling shorts',
    'a white crop tank and blue yoga pants',
    'a red sports bra and tiny running shorts',
    'a lavender seamless workout set',
  ], ['in a modern gym', 'on a yoga mat in a sunlit studio', 'on a rooftop running track at sunrise', 'in a boxing gym', 'by the mirror of a home gym']],
  ['beach', /beach|surf|lifeguard|swim|pool|yacht|island|tropical/i, [
    'a tiny red string bikini', 'a white triangle bikini', 'a black high-cut one-piece swimsuit', 'a leopard-print bikini',
    'a turquoise bikini with gold rings', 'a hot pink bikini', 'an orange bikini with a sarong tied around her hips', 'a navy and white striped bikini',
  ], ['on a sunny tropical beach', 'on a yacht deck on the open sea', 'by an infinity pool at sunset', 'standing in shallow turquoise water', 'on a beach at golden hour', 'on a lounger at a luxury resort pool']],
  ['club', /bartender|club|stripper|casino|nightlife|singer|waitress|party|bar\b/i, [
    'a silver sequin mini dress with a plunging neckline', 'a red satin mini dress with a bare back', 'a black leather mini dress with cutouts',
    'a gold metallic halter mini dress', 'a hot pink bodycon dress', 'a royal blue sequin corset top and a leather mini skirt',
  ], ['in a neon-lit club at night', 'in a VIP booth at a nightclub', 'leaning on a glowing bar', 'on a city street at night lit by neon signs', 'in a casino full of golden lights']],
  ['goth', /succubus|demon|devil|vampire|witch|goth|ghost|cemetery|haunt|cursed/i, [
    'a black satin corset, a choker and fishnet stockings', 'a deep red velvet corset dress', 'a black leather bodysuit with silver buckles',
    'a black satin slip with lace trim and a choker', 'a dark purple velvet gown with a plunging neckline', 'a black vinyl mini dress and thigh-high boots',
  ], ['in a dark gothic bedroom lit by red candles', 'in a moonlit castle hall', 'in a candlelit Victorian parlor', 'in a misty graveyard at night']],
  ['police', /police|cop|officer|soldier|military|detective|bodyguard|spy|assassin|agent|warden|prison|guard/i, [
    'a tight police uniform shirt unbuttoned to show her black bra, tiny shorts and a duty belt',
    'a fitted navy tactical vest over a black tank top and cargo pants',
    'a black leather jacket over a red bra and tight jeans',
    'a tight black catsuit unzipped low',
    'a fitted khaki military shirt knotted at the waist and short shorts',
  ], ['on a moody city street at night', 'leaning on a police car under street lights', 'in a dim interrogation room', 'on a rainy rooftop at night']],
  ['doctor', /doctor|dentist|scientist|vet|surgeon|therapist/i, [
    'an open white coat over a black satin bra and a tight mini skirt', 'a white coat over a tight red bodycon dress', 'a fitted navy scrub top unzipped low',
    'an open white coat over a lilac silk camisole', 'a white coat over a black bodycon dress, with a stethoscope',
  ], ['in a sleek modern clinic', 'in a private office with a city view', 'in a bright exam room', 'in a lab with glowing screens']],
  ['fantasy', /elf|fairy|princess|queen|knight|warrior|viking|ranger|mermaid|fox|bunny|dragon|angel|alien|goddess|sorceress|alpha|wolf|\bpack\b|kitty|neko|cat girl/i, [
    'an ornate gold armored bikini top and a flowing silk skirt', 'a white silk gown with a plunging neckline and a thigh slit',
    'a black leather corset and a long slit skirt', 'a jeweled emerald bralette and a flowing satin skirt', 'a silver chainmail top and a short leather skirt',
    'a crimson velvet gown with a corset bodice', 'a sapphire satin dress with gold embroidery', 'a fur-trimmed leather top and a short leather skirt',
  ], ['in an enchanted glowing forest', 'in a candlelit throne room', 'on a castle balcony under two moons', 'beside a magical waterfall', 'in a crystal cave glowing with blue light', 'in a palace bedchamber with silk curtains']],
  ['rich', /model|influencer|celebrity|actress|famous|rich|heiress|socialite/i, [
    'a plunging red satin gown with a thigh-high slit', 'a black sequin evening dress with a deep neckline', 'a white designer bodycon dress',
    'an emerald silk gown with an open back', 'a gold metallic mini dress', 'a fitted black tuxedo blazer dress',
  ], ['in a luxury penthouse with city lights', 'on a red carpet with camera flashes', 'aboard a private jet', 'on a Paris balcony at sunset', 'in a five-star hotel suite']],
  ['gamer', /gamer|streamer|cosplay|nerd/i, [
    'a tiny cropped top and short shorts', 'a cropped black hoodie unzipped low over a bra, and shorts', 'a gaming headset, a white crop top and pink shorts',
    'a tight cropped gaming jersey and shorts', 'a cosplay outfit with a corset top and a mini skirt',
  ], ['in a gaming room glowing with RGB lights', 'at a streaming setup with neon lights', 'in a dark room lit by computer screens']],
  ['biker', /biker|rocker|punk|guitar|mechanic|tomboy/i, [
    'a leather bra top and tight leather pants', 'a cropped leather jacket over a black bandeau and ripped jeans', 'a white tank top with grease smudges and low-slung overalls',
    'a red leather corset and black jeans', 'a black bandana top and denim shorts',
  ], ['in a gritty garage at dusk', 'leaning on a motorcycle at sunset', 'outside a desert roadside bar', 'in a smoky rock club']],
  ['college', /college|student|classmate|campus|dorm/i, [
    'a tight crop top and low-rise jeans', 'a cropped sweater and a denim mini skirt', 'a white tube top and cargo pants',
    'a cropped band tee and a leather mini skirt', 'a tight ribbed tank top and jean shorts',
  ], ['in a stylish apartment', 'at a rooftop party', 'at a house party at night', 'in a loft with big windows']],
  ['flight', /flight attendant|stewardess|airline|pilot/i, [
    'a fitted navy flight attendant uniform with a short pencil skirt, a silk neck scarf and heels',
    'a red flight attendant dress unbuttoned low with a little uniform hat',
    'a crisp white uniform blouse unbuttoned over a black bra, a navy mini skirt and a pilot cap',
    'a tight sky blue flight attendant dress with a deep neckline and a gold wing pin',
  ], ['in a first-class airplane cabin', 'in an airport lounge at night', 'in the cockpit of a private jet', 'aboard a luxury private jet']],
  ['kitchen', /chef|bak(er|ery)|barista|pastr|\bcook|caf[e\u00e9]|pizza|delivery/i, [
    'a tiny apron over a red satin slip dress',
    'a fitted white chef jacket unbuttoned low over a black bra',
    'a pink baker\u2019s apron over a crop top and a denim mini skirt',
    'a black barista apron over a tight white tank top and jeans',
    'a delivery-girl red crop polo, tiny shorts and a cap',
  ], ['in a professional kitchen after closing', 'in a cozy bakery full of pastries', 'behind a coffee shop counter in morning light', 'in a warm pizzeria at night', 'at a front door holding a delivery bag']],
  ['ranch', /cowgirl|ranch|country girl|\bfarm/i, [
    'denim shorts, a plaid shirt knotted under her chest, cowboy boots and a cowboy hat',
    'a white crop top, ripped jeans and a cowboy hat',
    'a suede fringe bikini top, denim cutoffs and cowboy boots',
    'a red bandana top, tight jeans and a cowboy hat',
  ], ['on a sunny ranch with horses behind her', 'in a hay barn at golden hour', 'on a rustic porch at sunset', 'leaning on a wooden fence in an open field']],
  ['artist', /painter|\bartist|florist|flower|writer|photograph|tattoo/i, [
    'a paint-splattered white shirt worn as a dress, unbuttoned low',
    'denim overalls with just a black bandeau underneath',
    'a yellow sundress with thin straps',
    'an off-shoulder cream sweater and tiny shorts',
    'a black crop top and low-rise jeans, showing off her tattoos',
  ], ['in a sunlit art studio full of canvases', 'in a flower shop full of roses', 'in a cozy loft with easels and big windows', 'in a garden at golden hour', 'in a moody tattoo studio']],
  ['snow', /\bski|snow|winter|lodge|christmas/i, [
    'a white knit sweater and tiny shorts',
    'a fitted white ski suit unzipped low over a red bra',
    'a red bikini',
    'a cozy cream cardigan over a satin cami and shorts',
  ], ['in a ski lodge by a crackling fireplace', 'on a snowy mountain balcony', 'in a steaming hot tub surrounded by snow', 'in a cabin with a Christmas tree and fairy lights']],
  ['racer', /race car|racer|driver|uber|taxi|motorsport/i, [
    'a racing jumpsuit unzipped to her waist over a sports bra',
    'a leather jacket over a tight red mini dress',
    'a fitted black crop top and tight racing-stripe pants',
    'a white tank top and denim shorts',
  ], ['in a race track pit lane', 'beside a sports car at night', 'in a garage with a supercar', 'in the driver\u2019s seat of a car at night']],
  ['royal', /empress|empire|priestess|royal|egypt|throne/i, [
    'a red silk gown with gold embroidery and a plunging neckline',
    'a white linen gown with a thigh slit and gold jewelry',
    'an emerald silk dress with a jeweled corset bodice',
    'a black velvet gown with a crown and a plunging neckline',
  ], ['in a grand palace hall', 'on a golden throne', 'in a palace bedchamber with silk curtains', 'on a palace balcony at sunset']],
  ['japan', /geisha|samurai|kimono|shrine/i, [
    'a red silk kimono slipping off one shoulder',
    'a fitted black kimono-style top, a short skirt and a katana',
    'a pink floral silk kimono loosely tied at the waist',
  ], ['in a cherry blossom garden', 'in a temple courtyard at dusk', 'in a lantern-lit tea house']],
  ['lover', /girlfriend|wife|roommate|neighbou?r|\bex\b|ex-|best friend|crush|date|fianc|bride|lover|landlady|childhood friend/i, [
    'a red satin bra and panties set', 'an oversized white men’s shirt unbuttoned low', 'a black satin slip dress', 'a pastel pink satin cami and shorts set',
    'a white cotton bralette and matching high-cut panties', 'a burgundy velvet bodysuit', 'a tight little black dress', 'a cream knit sweater dress slipping off one shoulder',
    'a lilac satin bra and panties with a matching robe', 'a cropped white tee and tiny pink shorts',
  ], ['in a sunlit bedroom with white sheets', 'on a cozy couch at night', 'in a kitchen in soft morning light', 'on a hotel balcony at sunset', 'in a candlelit bedroom', 'in a cozy cabin by the fireplace', 'in a loft apartment with big windows']],
];
const DEFAULT = ['other', null, [
  'a red bodycon mini dress', 'an emerald satin slip dress', 'a black leather mini skirt and a corset top', 'a white bikini', 'a hot pink latex mini dress',
  'a royal blue sequin mini dress', 'a denim mini skirt and a white crop top', 'a lilac satin corset top and jeans', 'a leopard-print mini dress',
  'a gold metallic halter mini dress', 'a black one-piece swimsuit with cutouts', 'a tight white ribbed tank top and jean shorts',
  'a cherry red satin bra and high-waisted panties', 'a sky blue string bikini', 'a burgundy velvet slip dress', 'a silver sequin crop top and a mini skirt',
  'a forest green knit crop top and a mini skirt', 'a white satin corset and high-waisted jeans', 'a black satin bodysuit', 'a cobalt blue bodycon dress with a side cutout',
], ['in a luxury hotel suite', 'on a rooftop terrace at sunset with the city behind her', 'on a sunny beach', 'on a yacht deck', 'on a neon-lit city street at night',
  'in a sunlit kitchen', 'in a cozy bedroom with fairy lights', 'by an infinity pool', 'in a modern loft with big windows', 'in a vintage car at night',
  'in a flower field at golden hour', 'on a balcony overlooking the ocean', 'in a candlelit room', 'in a stylish cocktail bar', 'in a marble bathroom',
  'in a cabin by a fireplace', 'on a city rooftop at night', 'in a greenhouse full of plants', 'outside a Paris café at dusk', 'in the desert at sunset',
  'in a penthouse at night', 'in a cozy living room on a rainy day', 'on a wooden pier at sunset', 'in a dressing room lined with mirrors']];

// Everyday clothes for everyone who isn't in the sexy set: normal, fitted and flattering, so she still looks hot.
const NORMAL = {
  nurse: ['fitted navy blue scrubs with a stethoscope around her neck', 'fitted ceil blue scrubs and a hospital ID badge', 'fitted teal scrubs, her hair tied back',
    'fitted wine-red scrubs under an open white cardigan', 'fitted black scrubs and a stethoscope', 'fitted lavender scrubs and a lanyard'],
  sister: ['a fitted white tee tucked into high-waisted mom jeans', 'a cropped grey hoodie and black leggings', 'a little floral sundress', 'a snug ribbed tank top and baggy cargo pants',
    'an oversized varsity jacket over a fitted tee and jeans', 'a fitted black turtleneck and a plaid mini skirt', 'a cozy knit sweater and denim shorts', 'a matching beige sweatsuit'],
  mom: ['a fitted cream turtleneck sweater and high-waisted jeans', 'a snug camel knit sweater dress', 'a white linen shirt and fitted trousers', 'a fitted black wrap dress',
    'a floral midi sundress', 'a silk blouse tucked into a pencil skirt', 'a fitted ribbed long-sleeve top and leggings', 'a belted denim shirt dress'],
  maid: ['a classic knee-length black maid uniform with a white apron', 'a grey housekeeping dress with a white collar and apron', 'a navy maid dress with a white apron'],
  teacher: ['a fitted cream blouse and a black pencil skirt, with glasses', 'a snug knit sweater and a plaid skirt, with glasses', 'a tailored blazer over a fitted white tee and trousers', 'a fitted sweater dress and thin glasses'],
  office: ['a tailored navy pantsuit with a silk blouse', 'a fitted grey blazer dress', 'a crisp white shirt tucked into high-waisted trousers', 'a fitted black sheath dress and a blazer',
    'a silk blouse and a pencil skirt', 'a beige trench coat over a fitted dress'],
  gym: ['a matching black sports bra and leggings set', 'a fitted tank top and running shorts', 'a sage green workout set', 'a zip-up track jacket over a sports bra and leggings', 'a fitted grey crop top and yoga pants'],
  beach: ['a white linen cover-up over a bikini', 'a one-piece swimsuit and a sun hat', 'a flowy sundress and sandals', 'a bikini top and denim shorts', 'a sporty one-piece swimsuit'],
  club: ['a little black dress', 'a satin slip dress and a leather jacket', 'a sequin top and fitted jeans', 'a fitted red dress', 'a black bodysuit and high-waisted trousers'],
  goth: ['a black lace long-sleeve dress', 'a leather jacket, a band tee and ripped black jeans', 'a black velvet dress and a choker', 'a long black coat over a fitted black dress'],
  police: ['a fitted police uniform with a duty belt', 'a fitted black tactical uniform', 'a leather jacket and dark jeans', 'a fitted suit with a badge on her belt', 'a fitted military uniform'],
  doctor: ['a white lab coat over a fitted blouse and trousers', 'fitted navy scrubs and a white coat', 'a white coat over a fitted sweater dress', 'fitted surgical scrubs and a scrub cap'],
  fantasy: ['an elegant flowing gown', 'fitted leather armor', 'a hooded traveling cloak over a fitted tunic', 'a silver embroidered gown', 'a fitted velvet dress and a cloak'],
  rich: ['an elegant evening gown', 'a tailored white pantsuit', 'a designer cocktail dress', 'a cashmere coat over a silk dress', 'a fitted satin midi dress'],
  gamer: ['an oversized hoodie and shorts, with a gaming headset', 'a fitted graphic tee and jeans', 'a cropped hoodie and joggers', 'a cozy cardigan and a gaming headset'],
  biker: ['a leather jacket, a white tee and jeans', 'a denim jacket and black jeans', 'mechanic overalls tied at the waist over a tank top', 'a leather jacket and leather pants'],
  college: ['a cropped sweater and jeans', 'a fitted hoodie and leggings', 'a plaid skirt and a fitted sweater', 'a denim jacket over a sundress', 'a fitted tee and a mini skirt'],
  flight: ['a fitted navy flight attendant uniform with a neck scarf', 'a red flight attendant uniform and a little hat', 'a fitted pilot uniform with a white shirt and tie'],
  kitchen: ['a white chef jacket', 'a black apron over a white tee and jeans', 'a pink apron over a sundress', 'a barista apron over a fitted sweater'],
  ranch: ['a plaid shirt, jeans, cowboy boots and a cowboy hat', 'a denim shirt and jeans with a cowboy hat', 'a fitted tank top and jeans with cowboy boots', 'a sundress and cowboy boots'],
  artist: ['paint-splattered overalls over a white tee', 'a linen sundress', 'an oversized shirt and jeans', 'a fitted black tee and jeans, showing her tattoos'],
  snow: ['a cozy knit sweater and leggings', 'a white ski jacket and a beanie', 'a fitted turtleneck and a scarf', 'a puffer jacket and a knit hat'],
  racer: ['a racing suit', 'a leather jacket and jeans', 'a fitted tee and cargo pants', 'a racing jacket over a tank top'],
  royal: ['an embroidered silk gown and a tiara', 'a velvet gown and a jeweled crown', 'a white linen gown with gold jewelry', 'an emerald silk gown'],
  japan: ['a red silk kimono', 'a pink floral kimono', 'a dark blue yukata', 'a black kimono with a gold obi'],
  lover: ['a fitted white tee and high-waisted jeans', 'a cozy oversized sweater and leggings', 'a little floral sundress', 'a fitted black turtleneck and a mini skirt',
    'a satin blouse and jeans', 'a cozy cardigan over a fitted tank top', 'a denim jacket over a sundress', 'a ribbed knit dress'],
  other: ['a fitted white tee and high-waisted jeans', 'a little black dress', 'a floral sundress', 'a cozy knit sweater and a mini skirt', 'a leather jacket over a fitted top',
    'a fitted turtleneck and trousers', 'a satin slip dress and a denim jacket', 'a cropped cardigan and jeans', 'a ribbed knit dress', 'a linen shirt and shorts'],
};

// Real-photo looks: phone pictures and snapshots, not studio or magazine shots, so nobody looks AI-made.
const CAMERAS = [
  'A candid iPhone photo in natural daylight', 'A casual photo taken by a friend on an iPhone', 'A mirror selfie taken on an iPhone', 'A front-camera selfie at arm\'s length',
  'An unedited smartphone snapshot in soft indoor light', 'A candid phone photo at golden hour', 'A casual Instagram photo in natural light', 'A 35mm film snapshot with soft grain',
];
const SEXY_CAMERAS = ['A boudoir photo in soft window light, shot on a phone', 'A late-night iPhone photo with the phone flash on'];
const FRAMING = ['Medium shot from the thighs up', 'Three-quarter shot from the knees up', 'Close-up portrait from the waist up', 'Medium shot from a slightly low angle', 'Medium shot from the hips up'];
const POSES = ['leaning toward the camera', 'looking back over her shoulder', 'running one hand through her hair', 'leaning against a wall', 'sitting with her legs crossed',
  'standing with one hand on her hip', 'twirling a strand of her hair', 'playing with her necklace', 'sitting on the edge of a table', 'walking toward the camera',
  'resting her chin on her hand', 'tucking her hair behind her ear', 'holding a coffee cup', 'laughing at something off camera'];
const SEXY_POSES = ['lying on her side propped up on one elbow', 'kneeling with her back arched', 'stretching her arms above her head', 'leaning forward with her hands on her knees',
  'slipping one strap off her shoulder', 'looking back over her shoulder', 'leaning toward the camera'];
const EXPRESSIONS = ['a playful smirk', 'a warm, natural smile', 'a relaxed smile', 'a confident look', 'a soft smile', 'a flirty look', 'a mischievous grin', 'a big genuine laugh', 'a dreamy look'];
const SEXY_EXPRESSIONS = ['a sultry, half-lidded gaze', 'a soft, sexy smile', 'a teasing bite of her lower lip', 'a flirty wink', 'a teasing pout', 'parted lips and a smoldering look'];
const MOOD = [[/Shy/, 'a shy, blushing smile'], [/Cold/, 'a cool, intense stare'], [/Dominant/, 'a commanding, confident gaze'], [/Tsundere/, 'an annoyed-but-flirty pout'],
  [/Yandere/, 'an intense, obsessive smile'], [/Naughty/, 'a naughty, teasing smile'], [/Flirtatious/, 'a flirty look and a playful smirk'], [/Caring|Sweet/, 'a warm, inviting smile'], [/Funny/, 'a cheeky grin']];
const FEATURES = ['light freckles across her nose and cheeks', 'a small beauty mark above her lip', 'high sculpted cheekbones', 'a soft heart-shaped face', 'a sharp, defined jawline',
  'naturally full lips', 'deep dimples', 'striking almond-shaped eyes', 'a cute upturned nose', 'thick, bold eyebrows', 'a tiny nose stud', 'long dark lashes',
  'a strong, elegant nose', 'catlike eyes', 'a gorgeous glowing smile', 'a few faint freckles on her shoulders'];
const MAKEUP = ['natural, barely-there makeup', 'light everyday makeup', 'mascara and glossy nude lips', 'soft pink blush', 'subtle winged eyeliner', 'a bronzed, sun-kissed glow', 'no makeup at all'];
const SEXY_MAKEUP = ['smoky eye makeup', 'glossy nude lips', 'subtle winged eyeliner', 'a bronzed, sun-kissed glow', 'berry-tinted lips'];
const BODY = ['a slim, toned figure', 'an athletic body with toned abs', 'a curvy hourglass figure', 'a tall, long-legged model figure', 'a voluptuous figure with wide hips', 'a fit, sculpted body', 'soft curves and a full bust'];
const HAIR_STYLES = ['in long, loose beach waves', 'in a sleek high ponytail', 'in a messy low bun with face-framing strands', 'in a chic shoulder-length bob', 'in long, voluminous blowout curls',
  'slicked back', 'swept over one shoulder', 'in a long braid over one shoulder', 'with curtain bangs', 'in tousled, just-woke-up waves', 'pinned up in an elegant updo',
  'worn long, sleek and straight', 'in a half-up, half-down style', 'in a wavy lob', 'in bouncy 90s-style curls', 'in a wet look, swept back', 'in glossy Hollywood waves', 'in tight natural curls'];
const HAIR_COLORS = ['platinum blonde', 'golden blonde', 'honey blonde', 'strawberry blonde', 'icy blonde', 'dirty blonde', 'ash blonde', 'blonde', 'chestnut brown', 'chestnut',
  'dark brown', 'light brown', 'brunette', 'copper red', 'auburn', 'red', 'ginger', 'jet black', 'black', 'silver', 'white', 'pink', 'purple', 'blue', 'brown', 'dark'];
const COLOR_RE = new RegExp('\\b(' + HAIR_COLORS.join('|') + ')\\b', 'i');
const EYES = ['blue', 'bright blue', 'green', 'hazel', 'grey', 'brown', 'ice-blue', 'dark brown'];

// Sexy outfits for only a couple of characters in each tag (3 in the big tags); everyone else wears normal clothes.
// Smallest tags pick first, and anyone already picked counts for all of her tags. Naughty/Seductive/Flirtatious go first.
const SPECIAL = {
  'hot-lauren-carter': {
    look: '26-year-old Canadian woman, long sun-bleached blonde hair, blue eyes, a deep golden tan',
    who: 'a stunningly beautiful 26-year-old Canadian woman with long sun-bleached blonde hair, blue eyes, a deep golden tan and a curvy hourglass figure with a large full bust, a tiny waist and a round, full butt',
    outfit: 'a tiny white string bikini', place: 'by a backyard pool on a hot summer afternoon', camera: 'A candid iPhone photo in bright sunlight', pose: 'looking back over her shoulder',
  },
};
const SEXY = new Set(Object.keys(SPECIAL));
const spicy = (c) => (c.tags.includes('Naughty') ? 0 : c.tags.includes('Seductive') ? 1 : c.tags.includes('Flirtatious') ? 2 : /Pure|Cute|Shy|Softheart|Clumsy/.test(c.tags.join(' ')) ? 9 : 3);
const tagCount = {};
for (const c of C) for (const t of c.tags || []) tagCount[t] = (tagCount[t] || 0) + 1;
for (const [tag, n] of Object.entries(tagCount).filter(([t]) => t !== 'Realistic').sort((a, b) => a[1] - b[1])) {
  const want = n >= 40 ? 3 : n >= 3 ? 2 : 1;
  const members = C.filter((c) => c.tags.includes(tag));
  let have = members.filter((c) => SEXY.has(c.id)).length;
  const cands = members.filter((c) => !SEXY.has(c.id) && spicy(c) < 9).sort((a, b) => spicy(a) - spicy(b) || h(a.id + tag) - h(b.id + tag));
  for (const c of cands) { if (have >= want) break; SEXY.add(c.id); have++; }
}

const groupIdx = {};
const manifest = [];
let rewritten = 0;
for (const c of C) {
  const role = `${c.name} ${c.description} ${(c.tags || []).join(' ')}`;
  const [gname, , sexyOutfits, places] = ROLES.find(([, re]) => re.test(role)) || DEFAULT;
  const sexy = SEXY.has(c.id);
  const sp = SPECIAL[c.id];
  const outfits = sexy ? sexyOutfits : NORMAL[gname];
  const gkey = gname + (sexy ? '+' : '');
  const i = (groupIdx[gkey] = (groupIdx[gkey] ?? h(gkey) % 97) + 1);
  const outfit = sp?.outfit || outfits[i % outfits.length];
  const place = sp?.place || places[(i * 3 + Math.floor(i / outfits.length)) % places.length];
  const k = c.id + ':v5';
  const cams = sexy ? CAMERAS.concat(SEXY_CAMERAS) : CAMERAS;
  const camera = sp?.camera || pick(['fantasy', 'royal'].includes(gname) || /two women/i.test(c.look) ? cams.filter((x) => !/selfie/.test(x)) : cams, k + 'cam');
  const pose = sp?.pose || (/mirror selfie/.test(camera) ? 'holding her phone up to a big mirror' : /front-camera selfie/.test(camera) ? 'holding her phone out at arm\'s length'
    : pick(sexy ? POSES.concat(SEXY_POSES) : POSES, k + 'pose'));
  const tagMood = MOOD.find(([re]) => re.test((c.tags || []).join(' ')) && (sexy || !/naughty/.test(re.source.toLowerCase())));
  const expression = tagMood && h(k + 'mood') % 2 ? tagMood[1] : pick(sexy ? EXPRESSIONS.concat(SEXY_EXPRESSIONS) : EXPRESSIONS, k + 'exp');
  const feature = pick(FEATURES, k + 'feat');

  let who;
  const m = c.look.match(/^(\d+)-year-old (.+?) woman,\s*(.+)$/);
  if (sp) {
    c.look = sp.look;
    who = sp.who;
  } else if (m && !/two women/i.test(c.look)) {
    const [, age, eth, rest] = m;
    const eyes = (rest.match(/([\w-]+(?: [\w-]+)?) eyes/) || [])[1] || pick(EYES, k + 'eyes');
    const hairText = rest.replace(/,?\s*[\w-]+(?: [\w-]+)? eyes.*$/, '').replace(/,\s*(light freckles|a small beauty|high sculpted|a soft heart|a sharp|naturally full|deep dimples|striking|a cute upturned|thick, bold|a tiny nose|long dark lashes|a strong|catlike|a wide, bright|a gorgeous glowing|a few faint).*$/, '');
    const color = (hairText.match(COLOR_RE) || [])[1];
    const fantasyLook = !color && hairText.split(' ').length > 5; // e.g. "gorgeous demon woman horns red eyes"
    if (color && !fantasyLook) {
      const hair = `${color.toLowerCase() === 'dark' ? 'dark brown' : color.toLowerCase()} hair ${pick(HAIR_STYLES, k + 'hair')}`;
      c.look = `${age}-year-old ${eth} woman, ${hair}, ${eyes} eyes, ${feature}`;
      rewritten++;
      who = `a stunningly beautiful ${Math.max(Number(age), 25)}-year-old ${eth} woman with ${hair}, ${eyes} eyes and ${feature}`;
    } else {
      who = `a stunningly beautiful ${Math.max(Number(age), 25)}-year-old ${(eth + ' woman, ' + rest).replace(/\b(cute|young|little|petite|girl|small)\b/gi, '').replace(/\s{2,}/g, ' ')}, with ${feature}`;
    }
  } else if (/two women/i.test(c.look)) {
    who = 'two stunningly beautiful grown women in their late twenties posing together';
  } else {
    const age = Math.max(Number((c.look.match(/(\d+)-year-old/) || [])[1]) || 26, 25);
    who = `a stunningly beautiful ${age}-year-old ${c.look.replace(/^\d+-year-old\s*/, '').replace(/\b(cute|young|little|petite|girl|small)\b/gi, '').replace(/\s{2,}/g, ' ')}, with ${feature}`;
  }
  const two = /^two /.test(who);
  const makeup = pick(sexy ? SEXY_MAKEUP : MAKEUP, k + 'mk');
  const body = sp ? '' : ` and ${two ? 'gorgeous figures' : pick(BODY, k + 'body')}`;
  const vibe = sexy ? 'confident and seductive' : 'confident, natural and effortlessly hot';
  const prompt = `${camera} of ${who}, ${makeup}${body}. ${two ? 'They are' : 'She is'} wearing ${outfit}, ${two ? 'posing close together' : pose}, ${place}, with ${expression}. ${two ? 'They are clearly grown women' : 'She is clearly a grown woman'} with mature adult facial features, ${vibe}. ${pick(FRAMING, k + 'frame')}. A real, unretouched photo: natural skin texture with visible pores and tiny imperfections, flyaway hairs, realistic everyday lighting and shadows, ordinary background details, no filter, no airbrushing, no studio lighting, not CGI, looks exactly like a real photo of a real woman.`;
  manifest.push({ file: c.image.replace('/portraits/', ''), prompt, seed: h(k), group: gname + (sexy ? '+sexy' : '') });
}
const counts = {};
for (const e of manifest) counts[e.group] = (counts[e.group] || 0) + 1;
console.log('characters', C.length, 'looks rewritten', rewritten, 'sexy', SEXY.size, counts);
console.log('distinct prompts', new Set(manifest.map((e) => e.prompt)).size);
if (flag === '--write') {
  const fmt = (c) => '{ ' + Object.entries(c).map(([k, v]) => k + ': ' + (Array.isArray(v) ? '[' + v.map((x) => JSON.stringify(x)).join(',') + ']' : JSON.stringify(v))).join(', ') + ' }';
  fs.writeFileSync(APP, src.slice(0, aStart) + '[\n' + C.map((c) => '  ' + fmt(c)).join(',\n') + '\n]' + src.slice(aEnd));
  fs.writeFileSync(OUT, JSON.stringify(manifest.map(({ group, ...e }) => e), null, 1));
  console.log('written');
}
