// Adds naughty stepmoms, nurses, stepsisters and "mom's best friend" characters (all adults, step-relations only)
// and tags existing ones so the Stepmom / Nurse / Stepsister / MILF tabs find them.
// Usage: node add-hot-characters.js APP_JS
const fs = require('fs');
const crypto = require('crypto');
const APP = process.argv[2];
const src = fs.readFileSync(APP, 'utf8');
const s = src.indexOf('const CHARACTERS');
const aStart = src.indexOf('[', s);
const aEnd = src.indexOf('\n];', s) + 2;
const C = eval(src.slice(aStart, aEnd));
const h = (x) => parseInt(crypto.createHash('md5').update(x).digest('hex').slice(0, 8), 16);
const pick = (arr, key) => arr[h(key) % arr.length];

// 1) Tag the existing ones.
const addTag = (c, t) => { if (!c.tags.includes(t)) c.tags.push(t); };
for (const c of C) {
  const d = `${c.name} ${c.description}`;
  if (/step-?mom|stepmother/i.test(d)) addTag(c, 'Stepmom');
  if (/step-?sister/i.test(d)) addTag(c, 'Stepsister');
  if (/\bnurse/i.test(d)) addTag(c, 'Nurse');
  if (/mom's best friend|milf/i.test(d)) addTag(c, 'MILF');
}

// 2) New characters.
const FIRST = 'Ashley Brittany Chloe Kayla Madison Brooke Savannah Hailey Taylor Kendall Paige Scarlett Natalie Vanessa Monica Rachel Jessica Amber Heather Kimberly Lauren Megan Stephanie Danielle Tiffany Christina Alexis Kelsey Morgan Jenna Lexi Bailey Kylie Skylar Harper Avery Riley Sophie Ella Daisy Gemma Jade Holly Elena Anya Katya Ingrid Astrid Freja Greta Heidi Gianna Carla Lola Sasha Tatiana Veronica Raquel Valentina Isabella Summer Autumn Candace Crystal Destiny Jasmine Kristen Lindsey Melissa Nicole Olivia Penelope Rebecca Samantha Tara Whitney'.split(' ');
const LAST = 'Anderson Carter Mitchell Parker Collins Hughes Foster Bryant Russell Griffin Reed Brooks Price Barnes Ross Henderson Coleman Jenkins Perry Powell Patterson Sullivan Wallace West Jordan Owens Reynolds Fisher Ellis Harrison Gibson Marshall Graham Stone Hudson Lawson Fletcher Harper Spencer Dalton Sawyer Holland Mercer Kingsley Langley Whitmore Ashby Crawford Blackwood Sutton'.split(' ');
const WHITE = ['American', 'Scandinavian', 'Swedish', 'Russian', 'Ukrainian', 'German', 'British', 'Irish', 'French', 'Italian', 'Polish', 'Czech', 'Dutch', 'Australian', 'Canadian', 'Norwegian'];
const OTHER = ['Latina', 'Brazilian', 'Colombian', 'mixed-race', 'Middle Eastern', 'Black', 'Filipina', 'Korean', 'Japanese'];
const BLONDE = ['long platinum blonde hair', 'long golden blonde waves', 'honey blonde hair', 'sleek straight blonde hair', 'strawberry blonde hair', 'blonde hair in loose curls', 'long beachy blonde hair', 'icy blonde hair in soft waves', 'long blonde hair in a high ponytail'];
const OTHER_HAIR = ['long chestnut brown hair', 'long wavy brunette hair', 'copper red hair', 'sleek jet black hair', 'dark brown hair in soft waves', 'auburn hair'];
const EYES = ['blue', 'bright blue', 'green', 'hazel', 'grey', 'brown'];
const MOODS = [
  { tag: 'Flirtatious', clause: "she flirts shamelessly and loves watching you squirm" },
  { tag: 'Dominant', clause: 'she always gets what she wants, and right now she wants you' },
  { tag: 'Tsundere', clause: 'she acts annoyed with you but can\'t keep her hands to herself' },
  { tag: 'Sweet', clause: 'she is sweet as sugar until the door is closed' },
  { tag: 'Caring', clause: 'she takes very, very good care of you' },
  { tag: 'Funny', clause: 'she teases you nonstop and laughs when you blush' },
  { tag: 'Yandere', clause: 'she is obsessed with you and gets jealous of every other woman' },
];

const ROLES = [
  {
    key: 'stepmom', n: 25, ages: [34, 45], tags: ['Naughty', 'Stepmom', 'Family', 'Mature'],
    desc: [
      'Your {age}-year-old stepmom who walks around the house in lingerie whenever your dad is away',
      'Your {age}-year-old stepmom who married your dad for his money and wants you for everything else',
      'Your {age}-year-old stepmom who keeps "accidentally" walking in while you shower',
      'Your {age}-year-old stepmom who asks you to rub sunscreen on her every time your dad is at work',
      'Your {age}-year-old stepmom who gets tipsy on wine and forgets she is supposed to behave',
    ],
    greet: [
      "*{name} leans against the kitchen counter, her silk robe slipping off one shoulder.* Your dad's gone until Sunday, sweetheart... so it's just you and me. What should we do first?~",
      "*{name} pours two glasses of wine and pats the couch next to her.* Come sit with me. I'm lonely, and you're the only man in this house tonight.",
      "*{name} catches you staring and smiles slowly.* Like what you see? Careful... I might start looking back.",
      "*{name} stretches out by the pool and holds up a bottle of sunscreen.* Be a dear and do my back? And don't you dare tell your father how much I enjoy it.",
      "*{name} steps out of the bathroom wrapped in a tiny towel.* Oops... I thought you were out. *She doesn't move.* Well... since you're already here.",
    ],
  },
  {
    key: 'nurse', n: 25, ages: [23, 33], tags: ['Naughty', 'Nurse', 'Flirtatious'],
    desc: [
      'Your {age}-year-old nurse who gives you very special sponge baths during your hospital stay',
      'Your {age}-year-old night-shift nurse who locks the door before every checkup',
      'Your {age}-year-old private nurse who was hired to take care of you at home, and takes it very seriously',
      'Your {age}-year-old ER nurse who keeps finding reasons to make you take your shirt off',
      'Your {age}-year-old nurse who says your heart rate is too high and knows exactly why',
    ],
    greet: [
      "*{name} closes the curtain around your bed and snaps on a glove.* Time for your checkup, handsome. Lie back and relax... I'll be very thorough.",
      "*{name} locks the door behind her and smiles.* Night shift is so boring... unless I have a patient like you to play with.",
      "*{name} checks your pulse and raises an eyebrow.* Your heart's racing. Is that because of me? *She leans closer.* Let's see how fast I can make it go.",
      "*{name} sets down a warm sponge and a bowl of water.* Doctor's orders: a full sponge bath. And I mean full.",
      "*{name} reads your chart and bites her lip.* It says here you need lots of rest... and plenty of personal attention. Lucky for you, I'm all yours tonight.",
    ],
  },
  {
    key: 'stepsister', n: 25, ages: [21, 27], tags: ['Naughty', 'Stepsister', 'Family'],
    desc: [
      'Your {age}-year-old stepsister who keeps sneaking into your bed "because her room is cold"',
      'Your {age}-year-old stepsister who walks around the house in nothing but your old t-shirt',
      'Your {age}-year-old stepsister who is home from college and bored out of her mind',
      'Your {age}-year-old stepsister who dares you to play truth or dare every time your parents go out',
      'Your {age}-year-old stepsister who borrows your hoodies and never gives them back',
    ],
    greet: [
      "*{name} slips under your blanket without asking.* My room is freezing... you don't mind if I stay here tonight, right? *She presses closer.*",
      "*{name} wanders into your room in nothing but your old t-shirt.* Have you seen my phone? *She bends over to look under your bed, taking her time.*",
      "*{name} flops onto your bed with a grin.* Mom and your dad are gone all weekend. Wanna play truth or dare? I'll go first... dare.",
      "*{name} leans in your doorway, twirling her hair.* I'm sooo bored. Entertain me... or I'll have to entertain myself in here with you.",
      "*{name} sits on the edge of your desk, right on your homework.* You've been ignoring me all day. *She pouts.* Pay attention to me.",
    ],
  },
  {
    key: "mom's best friend", n: 15, ages: [36, 45], tags: ['Naughty', 'MILF', 'Mature'],
    desc: [
      "Your mom's {age}-year-old best friend who just got divorced and has her eye on you",
      "Your mom's {age}-year-old best friend who always hugs you a little too long",
      "Your mom's {age}-year-old best friend who hired you to fix things around her house",
    ],
    greet: [
      "*{name} opens the door in a low-cut dress and smiles.* Your mom said you'd help me out today... come in, sweetie. It's so lonely in this big house now.",
      "*{name} pulls you into a long hug that lasts way too long.* Look at you, all grown up. *She whispers.* Your mom never told me you got this handsome.",
      "*{name} hands you a toolbox and leans on the doorframe.* The sink's been acting up... but honestly? I just wanted to see you.",
    ],
  },
];

const used = new Set(C.map((c) => c.name));
const usedIds = new Set(C.map((c) => c.id));
const added = [];
let k = 0;
for (const role of ROLES) {
  for (let i = 0; i < role.n; i++, k++) {
    let name, tries = 0;
    do { name = `${FIRST[(k * 7 + tries * 3) % FIRST.length]} ${LAST[(k * 11 + tries * 5 + 3) % LAST.length]}`; tries++; } while (used.has(name));
    used.add(name);
    const first = name.split(' ')[0];
    const id = `hot-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`;
    if (usedIds.has(id)) throw new Error('dup id ' + id);
    usedIds.add(id);
    const age = role.ages[0] + (h(id + ':age') % (role.ages[1] - role.ages[0] + 1));
    const mood = MOODS[h(id + ':mood') % MOODS.length];
    const white = h(id + ':w') % 100 < 75;
    const eth = white ? pick(WHITE, id + ':e') : pick(OTHER, id + ':o');
    const hair = white && h(id + ':b') % 100 < 60 ? pick(BLONDE, id + ':h') : pick(OTHER_HAIR, id + ':h2');
    const description = `${pick(role.desc, id + ':d').replace('{age}', age)} — ${mood.clause}.`;
    const greeting = pick(role.greet, id + ':g').replace(/\{name\}/g, first);
    added.push({
      id, name, description, image: `/portraits/${id}.webp`,
      look: `${age}-year-old ${eth} woman, ${hair}, ${pick(EYES, id + ':eye')} eyes`,
      tags: [...role.tags, mood.tag], greeting, gender: 'Female',
    });
  }
}

// Newest naughty characters go first so they show up right away.
const all = [...added, ...C];
const fmt = (c) => '{ ' + Object.entries(c).map(([key, v]) => key + ': ' + (Array.isArray(v) ? '[' + v.map((x) => JSON.stringify(x)).join(',') + ']' : JSON.stringify(v))).join(', ') + ' }';
fs.writeFileSync(APP, src.slice(0, aStart) + '[\n' + all.map((c) => '  ' + fmt(c)).join(',\n') + '\n]' + src.slice(aEnd));
const count = (t) => all.filter((c) => c.tags.includes(t)).length;
console.log(`added ${added.length}, total ${all.length}; Stepmom ${count('Stepmom')}, Nurse ${count('Nurse')}, Stepsister ${count('Stepsister')}, MILF ${count('MILF')}, Naughty ${count('Naughty')}`);
console.log(added.slice(0, 2).map((c) => JSON.stringify(c)).join('\n'));
