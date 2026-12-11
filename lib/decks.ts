/**
 * Original Jurgun question decks. Every prompt has one true answer; players
 * invent believable fakes. `alts` lists other spellings of the truth so a
 * player can't sneak the real answer in as a "fake".
 */
export interface Question {
  id: string;
  prompt: string;
  answer: string;
  alts?: string[];
}

export interface Deck {
  id: string;
  name: string;
  emoji: string;
  description: string;
  questions: Question[];
}

type Raw = [prompt: string, answer: string, alts?: string[]];

function deck(id: string, name: string, emoji: string, description: string, raw: Raw[]): Deck {
  return {
    id,
    name,
    emoji,
    description,
    questions: raw.map(([prompt, answer, alts], i) => ({ id: `${id}-${i}`, prompt, answer, alts })),
  };
}

export const DECKS: Deck[] = [
  deck('strange', 'Strange But True', '🌀', 'Real facts that sound made up.', [
    ['A group of flamingos is called a ___.', 'flamboyance'],
    ['The dot above a lowercase "i" or "j" is called a ___.', 'tittle'],
    ['The plastic tip at the end of a shoelace is called an ___.', 'aglet'],
    ['The man who designed the Pringles can asked for some of his ashes to be buried in ___.', 'a Pringles can', ['pringles can', 'pringles tube']],
    ['In Switzerland, it is illegal to own just one ___.', 'guinea pig', ['guinea pigs']],
    ['The national animal of Scotland is the ___.', 'unicorn'],
    ['Wombat poop comes out shaped like ___.', 'cubes', ['cube', 'dice', 'squares']],
    ['The first item ever sold on eBay was a broken ___.', 'laser pointer'],
    ['The pleasant smell of rain falling on dry ground is called ___.', 'petrichor'],
    ['The smooth patch of skin between your eyebrows is called the ___.', 'glabella'],
    ['Before it was called Google, the search engine was named ___.', 'BackRub', ['back rub']],
    ['Oxford University is older than the ___ Empire.', 'Aztec'],
    ['Cleopatra lived closer in time to the ___ than to the building of the Great Pyramid.', 'Moon landing', ['first moon landing', 'apollo 11']],
    ['Bananas are slightly radioactive because they contain ___.', 'potassium'],
    ['Pots of honey found in ancient ___ tombs were still edible.', 'Egyptian', ['egypt']],
    ['The first webcam was set up at Cambridge University to watch a ___.', 'coffee pot', ['coffee machine']],
  ]),
  deck('words', 'Dictionary Deep Cuts', '📖', 'Real words. Guess what they mean.', [
    ['"Defenestration" is the act of ___.', 'throwing someone out of a window', ['throwing out of window', 'throwing someone out window']],
    ['"Borborygmus" is the rumbling sound made by ___.', 'your stomach', ['stomach', 'your belly', 'belly', 'intestines']],
    ['A "sesquipedalian" person loves using ___.', 'long words'],
    ['"Lethologica" is the inability to remember ___.', 'the word you want', ['right word', 'word you want', 'a word']],
    ['A "snollygoster" is a shrewd, unprincipled ___.', 'politician'],
    ['An "ultracrepidarian" is someone who gives opinions on ___.', 'things they know nothing about', ['things they know nothing about']],
    ['"Phosphenes" are the colours and shapes you see when you ___.', 'rub your closed eyes', ['rub your eyes', 'press on your eyes']],
    ['"Apricity" is the warmth of the ___ in winter.', 'sun', ['sunshine']],
    ['To "absquatulate" means to ___.', 'leave suddenly', ['leave abruptly', 'run away', 'leave in a hurry']],
    ['A "gongoozler" is someone who enjoys watching boats on ___.', 'canals', ['canal']],
    ['"Pandiculation" is stretching and ___ at the same time.', 'yawning', ['yawn']],
    ['To "cachinnate" means to ___ loudly.', 'laugh'],
    ['"Kakorrhaphiophobia" is the fear of ___.', 'failure', ['failing']],
    ['"Callipygian" means having nicely shaped ___.', 'buttocks', ['butt', 'bottom', 'behind']],
    ['"Crapulence" is the sick feeling you get from ___.', 'drinking too much', ['too much alcohol', 'hangover', 'overdrinking']],
  ]),
  deck('animals', 'Wild Kingdom', '🦦', 'The animal world is weirder than you think.', [
    ["A shrimp's heart is located in its ___.", 'head'],
    ['An octopus has ___ hearts.', 'three', ['3']],
    ['Sea otters hold ___ while they sleep so they don\'t drift apart.', 'hands', ['paws', 'each others hands']],
    ['Koala fingerprints are so similar to ___ that they could confuse a crime scene.', 'human fingerprints', ['humans', 'human', 'people']],
    ['Butterflies taste their food with their ___.', 'feet', ['legs']],
    ['A group of owls is called a ___.', 'parliament'],
    ['Axolotls can regrow ___.', 'lost limbs', ['limbs', 'legs', 'body parts']],
    ['A blue whale\'s tongue can weigh as much as an ___.', 'elephant'],
    ['Tardigrades are better known by the nickname ___.', 'water bears', ['water bear', 'moss piglets']],
    ['A rhino\'s horn is made of ___.', 'keratin'],
    ['Flamingos are pink because of what they ___.', 'eat', ['eat']],
    ['In seahorses, it is the males who ___.', 'give birth', ['get pregnant', 'carry babies', 'have babies']],
    ['A baby kangaroo is called a ___.', 'joey'],
    ['A group of crows is called a ___.', 'murder'],
    ['A blue whale\'s heart is roughly the size of a ___.', 'small car', ['car', 'bumper car']],
  ]),
  deck('history', "History's Footnotes", '📜', 'The bits your history teacher skipped.', [
    ['In 1932, the Australian army fought a "war" against ___ and lost.', 'emus', ['emu']],
    ['In the 1830s, ketchup was sold as a medicine for ___.', 'indigestion', ['diarrhea', 'upset stomach']],
    ['The shortest war in history, Britain vs Zanzibar in 1896, lasted about ___ minutes.', '38', ['thirty eight']],
    ['Some ancient Romans used ___ as mouthwash.', 'urine', ['pee', 'wee']],
    ['The Eiffel Tower was originally supposed to stand for only ___ years.', '20', ['twenty']],
    ['Abraham Lincoln is in the National ___ Hall of Fame.', 'Wrestling'],
    ['The first person ever fined for speeding, in England in 1896, was going ___ mph.', '8', ['eight']],
    ['Paper money was first used in ___.', 'China'],
    ['The name LEGO comes from Danish words meaning ___.', 'play well', ['play good']],
    ['Before he became a painter, Vincent van Gogh worked as an art dealer and a ___.', 'preacher', ['missionary', 'pastor', 'minister']],
    ['Before alarm clocks, "knocker-uppers" were paid to ___.', 'wake people up', ['wake you up', 'wake people', 'tap on windows']],
    ['Before the 1600s, most cultivated carrots were ___.', 'purple', ['purple or yellow']],
    ['Fortune cookies as we know them were popularised in ___.', 'California', ['usa', 'united states', 'america', 'san francisco']],
    ['Napoleon was once mobbed by a horde of ___ at a hunting party.', 'rabbits', ['bunnies', 'rabbit']],
  ]),
];

export function findDeckName(questionId: string): string | undefined {
  return DECKS.find((d) => questionId.startsWith(d.id + '-'))?.name;
}
