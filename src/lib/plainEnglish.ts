import type { CefrLevel } from '../types'

/**
 * Learner-dictionary plain-English simplifier inspired by the
 * Longman Defining Vocabulary (LDOCE) and Oxford 3000 (A1–B2).
 *
 * Converts dense dictionary / Wiktionary glosses into clear,
 * easy-to-understand English tailored to A1, A2, B1, or B2.
 */

// Ordered phrase-level simplifications (longest/most specific first)
const PHRASE_RULES: Array<[RegExp, string]> = [
  // Strip dictionary meta-labels & parentheticals first (handled before this too)
  [/\b(archaic|obsolete|rare|literary|poetic|formal|informal|colloquial|slang|dialect|dated|chiefly|usually|especially|figuratively|literally|idiomatic|historical|humorous|derogatory|offensive|vulgar|euphemistic|technical|arch\.|obs\.|fig\.|lit\.|esp\.|usu\.|etc\.)\b[:,]?\s*/gi, ''],
  [/\bin a way (that is|which is)\b/gi, 'in a way that is'],
  [/\bto cause (someone|something|a person|an object) to become\b/gi, 'to make $1'],
  [/\bto cause (someone|something|a person) to\b/gi, 'to make $1'],
  [/\bto cause to become\b/gi, 'to make'],
  [/\bto cause to be\b/gi, 'to make'],
  [/\bto cause to\b/gi, 'to make'],
  [/\bcharacterized by an absence of\b/gi, 'without'],
  [/\bcharacterized by a lack of\b/gi, 'without'],
  [/\bcharacterized by\b/gi, 'full of'],
  [/\bfull of no\b/gi, 'without'],
  [/\bin the vicinity of\b/gi, 'near'],
  [/\bvicinity of\b/gi, 'area near'],
  [/\ban endeavor\b/gi, 'an effort'],
  [/\ban endeavour\b/gi, 'an effort'],
  [/\bto diminish\b/gi, 'to reduce'],
  [/\bmarked by\b/gi, 'showing'],
  [/\baccompanied by\b/gi, 'coming with'],
  [/\bassociated with\b/gi, 'connected to'],
  [/\bconnected with\b/gi, 'connected to'],
  [/\bof or relating to\b/gi, 'about'],
  [/\bof or pertaining to\b/gi, 'about'],
  [/\bpertaining to\b/gi, 'about'],
  [/\brelating to\b/gi, 'about'],
  [/\breferring to\b/gi, 'about'],
  [/\bmelancholy or sorrow\b/gi, 'deep sadness'],
  [/\bmetallic alloy\b/gi, 'metal mix'],
  [/\bindustrial and plumbing applications\b/gi, 'factories, pipes, and everyday tools'],
  [/\bregular schedule\b/gi, 'set time'],
  [/\bfor shipment\b/gi, 'to send somewhere'],
  [/\bstretch of water\b/gi, 'area of water'],
  [/\bphysically, logically or mentally\b/gi, ''],
  [/\bintended to be mown for hay\b/gi, 'where grass grows tall'],
  [/\bcovered or cultivated with grass\b/gi, 'covered with grass'],
  [/\bpiece of land\b/gi, 'area of land'],
  [/\ba twist\b/gi, 'something twisted together'],
  [/\bone who occupationally works\b/gi, 'someone whose job is to work'],
  [/\bwho as a job works\b/gi, 'whose job is to work'],
  [/\boccupationally\b/gi, 'as a job'],
  [/\botherwise\b/gi, 'if not'],
  [/\btransport\b/gi, 'carry'],
  [/\bvehicles\b/gi, 'cars and trucks'],
  [/\bgoods\b/gi, 'things'],
  [/\bvibrate\b/gi, 'shake'],
  [/\bquiver\b/gi, 'shake slightly'],
  [/\bpasture\b/gi, 'grassy field'],
  [/\bshipment\b/gi, 'sending'],
  [/\borganization\b/gi, 'company or group'],
  [/\bstrands\b/gi, 'thin pieces'],
  [/\bstrand\b/gi, 'thin piece'],
  [/\balloy\b/gi, 'metal mix'],
  [/\bmetallic\b/gi, 'metal'],
  [/\bconvolution\b/gi, 'twist'],
  [/\bplumbing\b/gi, 'water pipe'],
  [/\bindustrial\b/gi, 'factory'],
  [/\bapplications\b/gi, 'uses'],
  [/\bephemeral duration\b/gi, 'very short time'],
  [/\btransient duration\b/gi, 'short time'],
  [/\bbrief duration\b/gi, 'short time'],
  [/\bshort duration\b/gi, 'short time'],
  [/\bquantities of\b/gi, 'amounts of'],
  [/\balleviate\b/gi, 'reduce'],
  [/\bdeparting\b/gi, 'leaving'],
  [/\bwithin\b/gi, 'inside'],
  [/\bunwilling person\b/gi, 'person who does not want'],
  [/\bconsisting of\b/gi, 'made of'],
  [/\bcomposed of\b/gi, 'made of'],
  [/\bmade up of\b/gi, 'made of'],
  [/\bin the process of\b/gi, 'currently'],
  [/\bthe act or process of\b/gi, 'when you'],
  [/\bthe act of\b/gi, 'when you'],
  [/\ban act of\b/gi, 'when you'],
  [/\bthe state or quality of being\b/gi, 'being'],
  [/\bthe quality of being\b/gi, 'being'],
  [/\bthe condition of being\b/gi, 'being'],
  [/\bthe state of being\b/gi, 'being'],
  [/\bin a state of\b/gi, 'feeling'],
  [/\blacking in\b/gi, 'without'],
  [/\ba feeling of strong\b/gi, 'strong'],
  [/\bhaving the quality of\b/gi, 'being'],
  [/\bin relation to\b/gi, 'about'],
  [/\bwith respect to\b/gi, 'about'],
  [/\bwith reference to\b/gi, 'about'],
  [/\bin accordance with\b/gi, 'following'],
  [/\bin contrast to\b/gi, 'unlike'],
  [/\bas opposed to\b/gi, 'not'],
  [/\bin spite of\b/gi, 'even with'],
  [/\bregardless of\b/gi, 'no matter'],
  [/\bby virtue of\b/gi, 'because of'],
  [/\bfor the sake of\b/gi, 'for'],
  [/\bon behalf of\b/gi, 'for'],
  [/\ba variety of\b/gi, 'different kinds of'],
  [/\ba wide range of\b/gi, 'many different'],
  [/\ba series of\b/gi, 'several'],
  [/\ba lack of\b/gi, 'not enough'],
  [/\ban absence of\b/gi, 'no'],
  [/\bmake an effort to\b/gi, 'try to'],
  [/\btake place\b/gi, 'happen'],
  [/\bbring about\b/gi, 'cause'],
  [/\bcarry out\b/gi, 'do'],
  [/\bfind out\b/gi, 'learn'],
  [/\bgive up\b/gi, 'stop trying'],
  [/\bvery quickly\b/gi, 'fast'],
  [/\bnot willing to\b/gi, 'not wanting to'],
  [/\bfull of energy\b/gi, 'energetic'],
  [/\bwithout delay\b/gi, 'right away'],
  [/\bfrom time to time\b/gi, 'sometimes'],
  [/\bon a regular basis\b/gi, 'regularly'],
  [/\bin the event that\b/gi, 'if'],
  [/\bprovided that\b/gi, 'if'],
  [/\bas long as\b/gi, 'if'],
  [/\bno longer\b/gi, 'not anymore'],
  [/\bused to refer to\b/gi, 'means'],
  [/\bused to describe\b/gi, 'describes'],
  [/\bused when talking about\b/gi, 'used for'],
  [/\bused to express\b/gi, 'shows'],
  [/\bin a manner that is\b/gi, 'in a way that is'],
  [/\bin a (\w+) manner\b/gi, 'in a $1 way'],
  [/\bcapable of being\b/gi, 'able to be'],
  [/\bunable to be\b/gi, 'impossible to'],
  [/\bwilling to\b/gi, 'ready to'],
  [/\bunwilling to\b/gi, 'not wanting to'],
  [/\bdisinclined to\b/gi, 'not wanting to'],
  [/\binclined to\b/gi, 'likely to'],
  [/\btending to\b/gi, 'often'],
  [/\bhaving a tendency to\b/gi, 'often'],
  [/\bexhibiting\b/gi, 'showing'],
  [/\bdemonstrating\b/gi, 'showing'],
  [/\bindicating\b/gi, 'showing'],
  [/\bsignifying\b/gi, 'meaning'],
  [/\bdenoting\b/gi, 'meaning'],
  [/\bdesignating\b/gi, 'naming'],
  [/\bpossessing\b/gi, 'having'],
  [/\blacking\b/gi, 'without'],
  [/\bdevoid of\b/gi, 'completely without'],
  [/\bfree from\b/gi, 'without'],
  [/\bfull of or covered with\b/gi, 'covered in'],
  [/\ba person who\b/gi, 'someone who'],
  [/\bone who\b/gi, 'someone who'],
  [/\bthat which\b/gi, 'the thing that'],
  [/\bsomething which\b/gi, 'something that'],
  [/\ba thing that\b/gi, 'something that'],
  [/\ban instance of\b/gi, 'a time when'],
  [/\ba period of time\b/gi, 'a time'],
  [/\bfor a short period\b/gi, 'for a short time'],
  [/\bfor a long period\b/gi, 'for a long time'],
  [/\bin order to\b/gi, 'to'],
  [/\bprior to\b/gi, 'before'],
  [/\bsubsequent to\b/gi, 'after'],
  [/\bwith regard to\b/gi, 'about'],
  [/\bwith respect to\b/gi, 'about'],
  [/\bin addition to\b/gi, 'as well as'],
  [/\bas a result of\b/gi, 'because of'],
  [/\bdue to the fact that\b/gi, 'because'],
  [/\bby means of\b/gi, 'using'],
  [/\bfor the purpose of\b/gi, 'for'],
  [/\bwith the intention of\b/gi, 'trying to'],
  [/\bto a great extent\b/gi, 'very much'],
  [/\bto a large degree\b/gi, 'mostly'],
  [/\ba great deal of\b/gi, 'a lot of'],
  [/\ba large number of\b/gi, 'many'],
  [/\ba small number of\b/gi, 'a few'],
  [/\ba small amount of\b/gi, 'a little'],
  [/\ba receptacle for\b/gi, 'a container for'],
  [/\ba vessel for\b/gi, 'a container or boat for'],
  [/\ban implement for\b/gi, 'a tool for'],
  [/\ba device used for\b/gi, 'a tool used for'],
  [/\ban apparatus for\b/gi, 'a machine or tool for'],
  [/\ba garment\b/gi, 'a piece of clothing'],
  [/\barticles of clothing\b/gi, 'clothes'],
  [/\ba dwelling\b/gi, 'a home'],
  [/\bplace of residence\b/gi, 'home'],
  [/\bhuman being\b/gi, 'person'],
  [/\byoung person\b/gi, 'child or teen'],
  [/\belderly person\b/gi, 'older person'],
  [/\bvery large\b/gi, 'huge'],
  [/\bextremely large\b/gi, 'huge'],
  [/\bvery small\b/gi, 'tiny'],
  [/\bextremely small\b/gi, 'tiny'],
  [/\bnot far from\b/gi, 'near'],
  [/\bnot easily\b/gi, 'hard to'],
  [/\bengage in\b/gi, 'do or join'],
  [/\bparticipate in\b/gi, 'join'],
  [/\bmake use of\b/gi, 'use'],
  [/\btake advantage of\b/gi, 'use'],
  [/\bgive rise to\b/gi, 'cause'],
  [/\bput an end to\b/gi, 'stop'],
  [/\bcome to an end\b/gi, 'end'],
  [/\bset out to\b/gi, 'start trying to'],
  [/\bturn into\b/gi, 'become'],
  [/\bsimilar to\b/gi, 'like'],
  [/\bdissimilar to\b/gi, 'different from'],
  [/\bidentical to\b/gi, 'exactly like'],
  [/\bresembling\b/gi, 'looking like'],
  [/\bresembles\b/gi, 'looks like'],
  [/\bresemble\b/gi, 'look like'],
  [/\bexceedingly\b/gi, 'very'],
  [/\bexceptionally\b/gi, 'very'],
  [/\bremarkably\b/gi, 'surprisingly'],
  [/\bsignificantly\b/gi, 'clearly'],
  [/\bsubstantially\b/gi, 'a lot'],
  [/\bgradually\b/gi, 'slowly'],
  [/\brapidly\b/gi, 'quickly'],
  [/\bswiftly\b/gi, 'quickly'],
  [/\bhastily\b/gi, 'quickly'],
  [/\bimmediately\b/gi, 'right away'],
  [/\binstantly\b/gi, 'right away'],
  [/\bpromptly\b/gi, 'quickly'],
  [/\bfrequently\b/gi, 'often'],
  [/\brepeatedly\b/gi, 'again and again'],
  [/\boccasionally\b/gi, 'sometimes'],
  [/\bseldom\b/gi, 'rarely'],
  [/\binfrequently\b/gi, 'not often'],
  [/\bapproximately\b/gi, 'about'],
  [/\broughly\b/gi, 'about'],
  [/\bpartially\b/gi, 'partly'],
  [/\bentirely\b/gi, 'completely'],
  [/\bwholly\b/gi, 'completely'],
  [/\bthoroughly\b/gi, 'completely'],
  [/\bsolely\b/gi, 'only'],
  [/\bmerely\b/gi, 'just'],
  [/\bsimultaneously\b/gi, 'at the same time'],
  [/\bsubsequently\b/gi, 'later'],
  [/\bpreviously\b/gi, 'before'],
  [/\bultimately\b/gi, 'in the end'],
  [/\beventually\b/gi, 'finally'],
  [/\bcontinually\b/gi, 'all the time'],
  [/\bperpetually\b/gi, 'always'],
  [/\btemporarily\b/gi, 'for a short time'],
  [/\bpermanently\b/gi, 'forever'],
  [/\bintentionally\b/gi, 'on purpose'],
  [/\bdeliberately\b/gi, 'on purpose'],
  [/\bunintentionally\b/gi, 'by accident'],
  [/\baccidentally\b/gi, 'by accident'],
  [/\breluctantly\b/gi, 'without wanting to'],
  [/\beagerly\b/gi, 'with excitement'],
  [/\bquietly and secretly\b/gi, 'secretly'],
]

// Single-word C1/C2/formal/academic -> simple A1/A2/B1 replacements
const WORD_MAP: Record<string, string> = {
  // Verbs
  utilize: 'use',
  utilizes: 'uses',
  utilized: 'used',
  utilizing: 'using',
  commence: 'start',
  commences: 'starts',
  commenced: 'started',
  initiate: 'start',
  terminate: 'end',
  cease: 'stop',
  ceases: 'stops',
  ceased: 'stopped',
  halt: 'stop',
  comprehend: 'understand',
  perceive: 'notice',
  perceived: 'noticed',
  discern: 'notice',
  observe: 'watch or notice',
  observed: 'watched',
  observing: 'watching',
  behold: 'see',
  glimpse: 'quick look',
  conceal: 'hide',
  concealed: 'hidden',
  concealing: 'hiding',
  obscure: 'hide',
  reveal: 'show',
  revealed: 'showed',
  display: 'show',
  demonstrate: 'show',
  indicate: 'show',
  signify: 'mean',
  assist: 'help',
  assisted: 'helped',
  assisting: 'helping',
  aid: 'help',
  obtain: 'get',
  obtained: 'got',
  acquire: 'get',
  acquired: 'got',
  procure: 'get',
  retrieve: 'bring back',
  fetch: 'go and get',
  reside: 'live',
  resides: 'lives',
  resided: 'lived',
  residing: 'living',
  situated: 'located',
  severity: 'seriousness',
  enthusiasm: 'strong interest',
  beverages: 'drinks',
  inhabit: 'live in',
  dwell: 'live',
  purchase: 'buy',
  purchased: 'bought',
  consume: 'eat or drink',
  consumed: 'eaten or used up',
  ingest: 'eat or drink',
  devour: 'eat quickly',
  depart: 'leave',
  departed: 'left',
  proceed: 'go forward',
  ascend: 'go up',
  descend: 'go down',
  traverse: 'cross',
  wander: 'walk around',
  stroll: 'walk slowly',
  hasten: 'hurry',
  flee: 'run away',
  pursue: 'follow or chase',
  evade: 'avoid',
  encounter: 'meet',
  congregate: 'gather together',
  assemble: 'gather or build',
  disperse: 'spread out',
  diminish: 'get smaller',
  dwindle: 'slowly become less',
  augment: 'increase',
  amplify: 'make louder or stronger',
  alleviate: 'make less painful',
  soothe: 'calm',
  agitate: 'upset',
  vex: 'annoy',
  ponder: 'think deeply about',
  contemplate: 'think about',
  recollect: 'remember',
  inquire: 'ask',
  interrogate: 'question',
  respond: 'answer',
  reply: 'answer',
  exclaim: 'say loudly',
  utter: 'say',
  converse: 'talk',
  endeavor: 'try',
  endeavour: 'try',
  attempt: 'try',
  strive: 'try hard',
  accomplish: 'finish',
  achieve: 'reach',
  attain: 'reach',
  comply: 'obey',
  refuse: 'say no',
  reject: 'say no to',
  abandon: 'leave behind',
  discard: 'throw away',
  retain: 'keep',
  preserve: 'keep safe',
  maintain: 'keep',
  possess: 'have',
  contain: 'hold',
  enclose: 'surround',
  surround: 'be all around',
  construct: 'build',
  erect: 'build',
  demolish: 'destroy',
  shatter: 'break into pieces',
  mend: 'fix',
  repair: 'fix',
  modify: 'change',
  alter: 'change',
  transform: 'change completely',
  render: 'make',
  provide: 'give',
  supply: 'give',
  grant: 'give',
  bestow: 'give',
  forbid: 'not allow',
  prohibit: 'not allow',
  permit: 'allow',
  enable: 'let',
  compel: 'force',
  coerce: 'force',
  persuade: 'convince',
  deceive: 'trick',
  imitate: 'copy',
  mimic: 'copy',
  ignite: 'light',
  extinguish: 'put out',
  illuminate: 'light up',
  emit: 'send out',
  radiate: 'shine out',
  vanish: 'disappear',
  emerge: 'come out',
  submerge: 'go under water',
  immerse: 'put deeply into',
  recline: 'lie back',
  slumber: 'sleep',
  weary: 'tired',
  exhausted: 'very tired',
  examine: 'look closely at',
  inspect: 'check closely',
  select: 'choose',
  estimate: 'guess',
  predict: 'guess before it happens',
  occur: 'happen',
  transpire: 'happen',
  endure: 'last through',
  withstand: 'stand strong against',
  tolerate: 'accept',
  loathe: 'hate',
  despise: 'hate',
  cherish: 'love and care for',
  adore: 'love very much',
  admire: 'respect and like',
  lament: 'feel very sad about',
  rejoice: 'feel very happy',

  // Nouns
  individual: 'person',
  individuals: 'people',
  inhabitant: 'person who lives there',
  companion: 'friend',
  companions: 'friends',
  acquaintance: 'person you know slightly',
  adversary: 'enemy',
  foe: 'enemy',
  benefactor: 'helper',
  youth: 'young person',
  infant: 'baby',
  elder: 'older person',
  multitude: 'crowd',
  residence: 'home',
  dwelling: 'home',
  abode: 'home',
  edifice: 'large building',
  structure: 'building',
  chamber: 'room',
  corridor: 'hallway',
  threshold: 'doorway',
  aperture: 'opening or hole',
  crevice: 'small crack',
  vicinity: 'area nearby',
  region: 'area',
  terrain: 'land',
  meadow: 'grassy field',
  precipice: 'steep cliff',
  chasm: 'deep crack in the ground',
  summit: 'top',
  apex: 'top',
  boulder: 'large rock',
  pebble: 'small smooth stone',
  foliage: 'leaves',
  vegetation: 'plants',
  stream: 'small river',
  brook: 'small river',
  tempest: 'strong storm',
  gale: 'very strong wind',
  breeze: 'gentle wind',
  moisture: 'wetness',
  vapour: 'steam or mist',
  vapor: 'steam or mist',
  illumination: 'light',
  radiance: 'bright light',
  luminance: 'brightness',
  dusk: 'early evening',
  twilight: 'soft evening light',
  automobile: 'car',
  vehicle: 'car or truck',
  vessel: 'boat or container',
  container: 'box or jar',
  receptacle: 'container',
  garment: 'piece of clothing',
  attire: 'clothes',
  apparel: 'clothes',
  footwear: 'shoes',
  beverage: 'drink',
  sustenance: 'food',
  feast: 'big meal',
  morsel: 'tiny piece of food',
  fragment: 'broken piece',
  remnant: 'small piece left over',
  remainder: 'part left over',
  quantity: 'amount',
  portion: 'part',
  magnitude: 'size',
  velocity: 'speed',
  duration: 'length of time',
  interval: 'short break in time',
  exterior: 'outside',
  interior: 'inside',
  periphery: 'outer edge',
  boundary: 'border or edge',
  surface: 'top layer',
  visage: 'face',
  countenance: 'face',
  stature: 'height',
  fatigue: 'tiredness',
  vigor: 'energy and strength',
  vigour: 'energy and strength',
  sorrow: 'sadness',
  grief: 'deep sadness',
  melancholy: 'quiet sadness',
  wrath: 'strong anger',
  fury: 'great anger',
  ire: 'anger',
  dread: 'great fear',
  terror: 'strong fear',
  mirth: 'happiness and laughter',
  joy: 'happiness',
  astonishment: 'big surprise',
  perplexity: 'confusion',
  anxiety: 'worry',
  affection: 'warm love',
  sympathy: 'kind understanding',
  compassion: 'deep kindness',
  courage: 'bravery',
  valor: 'bravery',
  wisdom: 'smart judgment',
  deception: 'trick or lie',
  conflict: 'fight or problem',
  dispute: 'argument',
  hazard: 'danger',
  peril: 'great danger',
  calamity: 'terrible event',
  fortune: 'luck or lots of money',
  wealth: 'lots of money',
  poverty: 'being very poor',
  employment: 'work or job',
  occupation: 'job',
  vocation: 'job',
  assistance: 'help',
  consent: 'permission',
  permission: 'okay to do something',
  prohibition: 'ban',
  remedy: 'cure or fix',
  ailment: 'illness',
  malady: 'illness',
  odour: 'smell',
  odor: 'smell',
  aroma: 'nice smell',
  fragrance: 'sweet smell',
  stench: 'bad smell',
  clutter: 'mess',
  debris: 'broken pieces',
  nocturnal: 'active at night',
  diurnal: 'active in the day',
  aquatic: 'living in water',
  terrestrial: 'living on land',
  arboreal: 'living in trees',
  canine: 'dog-like',
  feline: 'cat-like',
  equine: 'horse-like',
  avian: 'bird-like',

  // Adjectives
  sufficient: 'enough',
  adequate: 'good enough',
  abundant: 'plenty of',
  plentiful: 'plenty of',
  scarce: 'rare or hard to find',
  sparse: 'few and spread out',
  excessive: 'too much',
  immense: 'huge',
  enormous: 'huge',
  colossal: 'very huge',
  gigantic: 'huge',
  vast: 'very big',
  minute: 'tiny',
  minuscule: 'very tiny',
  diminutive: 'tiny',
  slender: 'thin',
  stout: 'strong and thick',
  robust: 'strong and healthy',
  sturdy: 'strong',
  feeble: 'very weak',
  frail: 'weak and easily hurt',
  fragile: 'easy to break',
  delicate: 'soft and easy to break',
  brittle: 'hard but easy to snap',
  rigid: 'stiff and hard to bend',
  flexible: 'easy to bend',
  elastic: 'stretchy',
  swift: 'fast',
  brisk: 'quick and energetic',
  sluggish: 'very slow',
  tranquil: 'calm and peaceful',
  serene: 'calm and quiet',
  placid: 'calm',
  turbulent: 'wild and rough',
  boisterous: 'noisy and energetic',
  agitated: 'upset and nervous',
  anxious: 'worried',
  apprehensive: 'worried',
  despondent: 'very sad and hopeless',
  gloomy: 'dark and sad',
  somber: 'serious and sad',
  sombre: 'serious and sad',
  cheerful: 'happy',
  jubilant: 'very happy',
  elated: 'very happy',
  ecstatic: 'extremely happy',
  affluent: 'rich',
  wealthy: 'rich',
  prosperous: 'rich and successful',
  impoverished: 'very poor',
  destitute: 'extremely poor',
  benevolent: 'kind and helpful',
  charitable: 'generous and kind',
  compassionate: 'kind and caring',
  courteous: 'polite',
  amiable: 'friendly',
  cordial: 'warm and friendly',
  hostile: 'unfriendly',
  malicious: 'mean and cruel',
  malevolent: 'cruel',
  cruel: 'unkind',
  valiant: 'brave',
  courageous: 'brave',
  fearless: 'brave',
  timid: 'shy and easily scared',
  cautious: 'careful',
  prudent: 'careful and wise',
  reckless: 'not careful',
  negligent: 'careless',
  diligent: 'hardworking',
  industrious: 'hardworking',
  indolent: 'lazy',
  astute: 'clever',
  shrewd: 'smart',
  ingenious: 'very clever',
  peculiar: 'strange',
  bizarre: 'very strange',
  unusual: 'not common',
  ordinary: 'normal',
  mundane: 'ordinary and boring',
  trivial: 'not important',
  crucial: 'very important',
  vital: 'very important',
  essential: 'needed',
  indispensable: 'absolutely needed',
  evident: 'clear',
  obvious: 'easy to see',
  apparent: 'clear',
  ambiguous: 'unclear',
  vague: 'not clear',
  authentic: 'real',
  genuine: 'real',
  counterfeit: 'fake',
  artificial: 'not natural',
  luminous: 'bright and glowing',
  radiant: 'bright and shining',
  vivid: 'bright and clear',
  dim: 'not bright',
  opaque: 'cannot see through',
  transparent: 'clear to see through',
  arid: 'very dry',
  parched: 'very dry',
  humid: 'warm and wet',
  damp: 'slightly wet',
  sodden: 'very wet',
  frigid: 'very cold',
  chilly: 'a little cold',
  tepid: 'slightly warm',
  scorching: 'very hot',
  sweltering: 'uncomfortably hot',
  ephemeral: 'lasting a very short time',
  transient: 'lasting a short time',
  fleeting: 'very short',
  eternal: 'lasting forever',
  perpetual: 'never stopping',
  ancient: 'very old',
  archaic: 'very old-fashioned',
  contemporary: 'modern',
  novel: 'new and unusual',
  imminent: 'about to happen soon',
  inevitable: 'certain to happen',
  probable: 'likely',
  reluctant: 'not wanting to',
  eager: 'excited and ready',
  keen: 'eager',
  numerous: 'many',
  diverse: 'different kinds of',
  identical: 'exactly the same',
  entire: 'whole',
  partial: 'only part of',
  inferior: 'worse',
  superior: 'better',
  ultimate: 'final',
  initial: 'first',
  primary: 'main',
  principal: 'main',
  numerically: 'by number',

  // Additional high-frequency dictionary-gloss words -> clear A1–B1 English
  depict: 'show or describe',
  depicts: 'shows or describes',
  evoke: 'bring to mind',
  convey: 'share or show',
  imply: 'suggest',
  exemplify: 'be a clear example of',
  manifest: 'show clearly',
  undergo: 'go through',
  restrain: 'hold back',
  induce: 'cause',
  preclude: 'stop from happening',
  facilitate: 'make easier',
  impede: 'slow down',
  hinder: 'make harder',
  exacerbate: 'make worse',
  mitigate: 'make less bad',
  ameliorate: 'make better',
  deteriorate: 'get worse',
  fluctuate: 'go up and down',
  persist: 'keep going',
  prevail: 'win or be most common',
  subside: 'become less strong',
  resume: 'start again',
  relinquish: 'give up',
  sustain: 'keep going',
  derive: 'come from',
  extract: 'pull out',
  allocate: 'give out for a use',
  distribute: 'share out',
  accumulate: 'build up slowly',
  deplete: 'use up',
  ensure: 'make sure',
  enforce: 'make people follow',
  neglect: 'not take care of',
  exploit: 'use unfairly',
  anticipate: 'expect',
  acknowledge: 'accept or admit',
  emphasize: 'point out strongly',
  emphasise: 'point out strongly',
  illustrate: 'show with an example',
  distinguish: 'tell the difference between',
  interpret: 'explain the meaning of',
  negotiate: 'talk to reach a deal',
  collaborate: 'work together',
  constitute: 'make up or form',
  verify: 'check that something is true',
  resolve: 'solve',
  eliminate: 'remove completely',
  suspend: 'stop for a short time',
  conserve: 'save and protect',
  adapt: 'change to fit',
  adjust: 'change slightly',
  surpass: 'do better than',
  exceed: 'go over',
  decline: 'go down or say no',
  accelerate: 'speed up',
  decelerate: 'slow down',
  reprimand: 'scold',
  commend: 'praise',
  condemn: 'say something is very wrong',
  proclaim: 'announce publicly',
  confess: 'admit',
  resign: 'leave a job',
  summon: 'call to come',
  retreat: 'move back',
  confront: 'face directly',
  intrude: 'come in without being asked',
  meddle: 'get involved where not wanted',
  linger: 'stay longer than usual',
  stagger: 'walk unevenly',
  trudge: 'walk slowly and heavily',
  sprinted: 'ran very fast',
  glance: 'quick look',
  stare: 'look for a long time',
  peer: 'look closely',
  mutter: 'speak quietly and unclearly',
  murmur: 'speak softly',
  shriek: 'scream loudly',
  sob: 'cry loudly',
  gasp: 'breathe in suddenly',
  glimmer: 'shine softly',
  gleam: 'shine brightly',
  flicker: 'shine weakly and unevenly',
  rustle: 'make a soft dry sound',
  clatter: 'make a loud knocking sound',

  // Extra B2/C1/C2 nouns -> A1–B1
  consequence: 'result',
  outcome: 'result',
  component: 'part',
  segment: 'part',
  criterion: 'rule for judging',
  criteria: 'rules for judging',
  premise: 'basic idea',
  notion: 'idea',
  prospect: 'chance or future plan',
  obstacle: 'something in the way',
  constraint: 'limit',
  incentive: 'reason to do something',
  commodity: 'thing bought and sold',
  revenue: 'money earned',
  expenditure: 'money spent',
  affliction: 'illness or pain',
  symptom: 'sign of illness',
  exhaustion: 'being very tired',
  apprehension: 'worry',
  resentment: 'bitter anger',
  indignation: 'anger about unfairness',
  gratitude: 'thankfulness',
  remorse: 'deep sorry feeling',
  comprehension: 'understanding',
  negotiation: 'discussion to agree',
  compromise: 'fair middle deal',
  consensus: 'general agreement',
  opposition: 'people against something',
  resistance: 'fighting back',
  rebellion: 'fighting against leaders',
  authority: 'power or control',
  obligation: 'duty',
  privilege: 'special right',
  penalty: 'punishment',
  offense: 'wrong act',
  offence: 'wrong act',
  verdict: 'final decision',
  testimony: 'spoken truth in court',
  evidence: 'proof',
  perimeter: 'outer edge',
  plateau: 'high flat land',
  cavern: 'large cave',
  blossom: 'flower',
  torrent: 'fast strong flow of water',
  drought: 'long time with no rain',
  frost: 'thin white ice',
  fog: 'thick low cloud',
  glare: 'very bright light',
  proportion: 'part compared to the whole',
  specimen: 'example or sample',
  artifact: 'old handmade object',
  artefact: 'old handmade object',
  ancestor: 'family member from long ago',
  descendant: 'later family member',
  trait: 'personal quality',
  attribute: 'quality',
  tendency: 'habit or likely behavior',
  phenomenon: 'something unusual that happens',
  circumstance: 'situation',
  dilemma: 'hard choice',
  predicament: 'difficult situation',
  quarrel: 'angry argument',
  ambition: 'strong goal',
  reputation: 'what people think of someone',
  heritage: 'family or cultural history',
  tradition: 'old custom',

  // Extra B2/C1/C2 adjectives -> A1–B1
  negligible: 'too small to matter',
  substantial: 'large and important',
  prominent: 'well-known or easy to see',
  conspicuous: 'very easy to notice',
  subtle: 'small and not obvious',
  bleak: 'cold, empty, and hopeless',
  dreary: 'dull and depressing',
  skeptical: 'not sure something is true',
  sceptical: 'not sure something is true',
  vigilant: 'watching carefully',
  resilient: 'able to bounce back',
  vulnerable: 'easy to hurt',
  durable: 'strong and lasting a long time',
  plausible: 'believable',
  arbitrary: 'chosen without a clear reason',
  deliberate: 'done on purpose',
  spontaneous: 'done suddenly without planning',
  inherent: 'built-in and natural',
  explicit: 'clearly stated',
  implicit: 'suggested but not directly said',
  tangible: 'real and touchable',
  feasible: 'possible to do',
  viable: 'able to work',
  deceptive: 'tricky or misleading',
  erroneous: 'wrong',
  accurate: 'correct',
  precise: 'exact',
  concise: 'short and clear',
  coherent: 'clear and logical',
  eloquent: 'well-spoken',
  extraordinary: 'amazing and rare',
  conventional: 'traditional and normal',
  innovative: 'new and creative',
  versatile: 'useful in many ways',
  obsolete: 'no longer used',
  preliminary: 'first or early',
  subsequent: 'coming after',
  concurrent: 'happening at the same time',
  mandatory: 'required by rule',
  optional: 'not required',
  mutual: 'shared by both sides',
  ineffective: 'not working well',
  productive: 'getting a lot done',
  fertile: 'good for growing plants',
  barren: 'empty and unable to grow things',
  steep: 'rising sharply',
  shallow: 'not deep',
  hollow: 'empty inside',
  dense: 'thick and packed tightly',
  cozy: 'warm and comfortable',
  cosy: 'warm and comfortable',
  gruesome: 'horrible and shocking',
  ghastly: 'very bad or scary',
  magnificent: 'very grand and beautiful',
  splendid: 'very good or beautiful',
  exquisite: 'very beautiful and delicate',
  wretched: 'very unhappy or bad',
  pitiful: 'making you feel sad for someone',
  furious: 'very angry',
  livid: 'extremely angry',
  terrified: 'very scared',
  petrified: 'extremely scared',
  stunned: 'very surprised',
  bewildered: 'very confused',
  perplexed: 'confused',
  fascinated: 'very interested',
  thrilled: 'very excited',
  miserable: 'very sad',
  content: 'calm and happy',
  proud: 'pleased with yourself',
  jealous: 'wanting what someone else has',
  envious: 'wanting what someone else has',
  stubborn: 'not willing to change your mind',
  generous: 'happy to give and share',
  selfish: 'caring only about yourself',
  humble: 'not proud or boastful',
  arrogant: 'thinking you are better than others',
  polite: 'kind and respectful',
  rude: 'not polite',
  honest: 'telling the truth',
  deceitful: 'dishonest',
  loyal: 'always supporting a friend',
  reliable: 'someone you can trust',
  clumsy: 'often dropping or hitting things',
  graceful: 'moving smoothly',
  awkward: 'uncomfortable or clumsy',
  urgent: 'needing action right away',
  critical: 'very important or judging faults',
  significant: 'important or noticeable',
  gradual: 'happening slowly',
  abrupt: 'sudden',
  sudden: 'happening quickly without warning',
  frequent: 'happening often',
  occasional: 'happening sometimes',
  rare: 'not common',
  widespread: 'happening in many places',
  distinct: 'clearly different',
  similar: 'almost the same',
  complex: 'not simple',
  complicated: 'hard to understand',
  straightforward: 'simple and clear',
}

// Words that should NOT be surfaced as "easy similar words" to A1–B2 learners
const HARD_SYNONYM_BLOCKLIST = new Set([
  'aloof', 'remote', 'detached', 'estranged', 'reticent', 'taciturn', 'quiver', 'vibrate',
  'shudder', 'palpitate', 'pasture', 'meadowland', 'shipment', 'consignment', 'convolution',
  'alloy', 'application', 'applications', 'specimen', 'edifice', 'abode', 'dwelling',
  'habitation', 'beverage', 'sustenance', 'attire', 'apparel', 'garment', 'visage',
  'countenance', 'melancholy', 'despondent', 'morose', 'somber', 'sombre', 'lugubrious',
  'perusal', 'discourse', 'endeavor', 'endeavour', 'procure', 'utilize', 'commence',
  'terminate', 'traverse', 'ascend', 'descend', 'congregate', 'diminish', 'dwindle',
  'augment', 'alleviate', 'ameliorate', 'perpetual', 'ephemeral', 'transient', 'ubiquitous',
  'corpulent', 'diminutive', 'minuscule', 'colossal', 'impecunious', 'affluent', 'opulent',
  'indigent', 'benevolent', 'magnanimous', 'malevolent', 'nefarious', 'valiant', 'intrepid',
  'timorous', 'trepidatious', 'fastidious', 'meticulous', 'indolent', 'lethargic', 'astute',
  'perspicacious', 'sagacious', 'peculiar', 'eccentric', 'mundane', 'prosaic', 'trivial',
  'crucial', 'indispensable', 'ambiguous', 'equivocal', 'enigmatic', 'opaque', 'pellucid',
  'limpid', 'arid', 'parched', 'frigid', 'sweltering', 'obsolete', 'archaic', 'antiquated',
  'ubiquitous', 'cacophony', 'epiphany', 'dichotomy', 'paradigm', 'plethora', 'myriad',
  'juxtapose', 'ameliorate', 'exacerbate', 'obfuscate', 'elucidate', 'corroborate',
  'acquiesce', 'recalcitrant', 'sanguine', 'phlegmatic', 'sycophant', 'zealous',
  'voracious', 'gregarious', 'loathsome', 'despicable', 'heinous', 'egregious',
  'salient', 'cogent', 'lucid', 'trenchant', 'esoteric', 'arcane', 'recondite',
  'nebulous', 'inchoate', 'incipient', 'nascent', 'moribund', 'superfluous', 'redundant',
  'impervious', 'impregnable', 'inexorable', 'immutable', 'capricious', 'mercurial',
  'tenacious', 'assiduous', 'sedulous', 'perfunctory', 'cursory', 'desultory',
  'supercilious', 'haughty', 'imperious', 'obsequious', 'deferential', 'bellicose',
  'pugnacious', 'querulous', 'irascible', 'choleric', 'magniloquent', 'grandiose',
  'ostentatious', 'pretentious', 'parsimonious', 'penurious', 'munificent', 'profligate',
  'licentious', 'austere', 'ascetic', 'hedonistic', 'prosaic', 'pedantic', 'didactic',
  'dogmatic', 'intransigent', 'obdurate', 'intractable', 'reprehensible', 'ignominious',
  'venerable', 'august', 'eminent', 'illustrious', 'nefarious', 'pernicious', 'deleterious',
  'salubrious', 'salutary', 'propitious', 'auspicious', 'ominous', 'portentous',
])

// Common A1–B2 defining vocabulary check (used to flag overly difficult words)
const HARD_SUFFIX_REGEX = /(?:ological|ification|ization|isation|istically|eousness|iousness|ability|ibility|mentally|tiously|ciously|ationally)$/i

const WORD_CHAR_LIMIT: Record<CefrLevel, number> = {
  A1: 82,
  A2: 115,
  B1: 160,
  B2: 220,
  C1: 290,
  C2: 400,
}

const MAX_WORDS_BY_LEVEL: Record<CefrLevel, number> = {
  A1: 14,
  A2: 20,
  B1: 26,
  B2: 38,
  C1: 55,
  C2: 80,
}

function cleanNoise(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]/g, '') // [archaic], [countable]
    .replace(/\([^)]*\)/g, '') // (formal), (biology)
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/e\.g\.,?\s*[^;.,]+/gi, '')
    .replace(/i\.e\.,?\s*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function replaceSingleWords(text: string): string {
  return text.replace(/\b([A-Za-z]+)\b/g, (match) => {
    const lower = match.toLowerCase()
    const rep = WORD_MAP[lower]
    if (!rep) return match
    // Preserve capitalization at sentence start
    if (match[0] === match[0].toUpperCase() && match[0] !== match[0].toLowerCase()) {
      return rep[0].toUpperCase() + rep.slice(1)
    }
    return rep
  })
}

function trimToLevel(text: string, targetLevel: CefrLevel): string {
  let out = text.trim()

  // Split semicolon-separated senses and keep first clear one for A1/A2/B1
  if (out.includes(';') && (targetLevel === 'A1' || targetLevel === 'A2' || targetLevel === 'B1')) {
    const parts = out.split(';').map((p) => p.trim()).filter((p) => p.length > 6)
    if (parts.length > 0) out = parts[0]
  }

  // Remove trailing "— ..." or ": ..." elaboration for A1/A2
  if ((targetLevel === 'A1' || targetLevel === 'A2') && /\s[—–:]\s/.test(out)) {
    const first = out.split(/\s[—–:]\s/)[0].trim()
    if (first.length >= 16) out = first
  }

  // Remove leading filler like "Specifically, " or "More generally, "
  out = out.replace(/^(specifically|generally|more specifically|more generally|broadly|strictly|by extension|also)[,\s]+/i, '')

  // Limit clauses at comma for A1 when too long
  const maxChars = WORD_CHAR_LIMIT[targetLevel]
  if (targetLevel === 'A1' && out.length > maxChars && out.includes(',')) {
    const first = out.split(',')[0].trim()
    if (first.length >= 14) out = first
  }

  // Word-count cap — prefer cutting cleanly at a natural clause boundary
  const words = out.split(/\s+/)
  const maxWords = MAX_WORDS_BY_LEVEL[targetLevel]
  if (words.length > maxWords) {
    // Try natural clause break before slicing mid-phrase
    const clauseBreak = out.match(/^(.{24,}?)(?:[,;—–:]|\s+(?:which|especially|such as|often used)\b)/i)
    if (clauseBreak && clauseBreak[1].split(/\s+/).length >= 5 && clauseBreak[1].split(/\s+/).length <= maxWords) {
      out = `${clauseBreak[1].replace(/[,;:\s]+$/, '')}.`
    } else {
      let shortened = words.slice(0, maxWords).join(' ')
      // Avoid trailing dangling prepositions/articles/modifiers/connectors
      let prev = ''
      while (shortened !== prev) {
        prev = shortened
        shortened = shortened.replace(
          /\s+(a|an|the|of|to|in|on|at|for|with|and|or|but|by|from|into|as|that|which|who|whose|when|where|while|if|is|are|was|were|be|very|quite|more|most|set|not)$/i,
          '',
        )
      }
      out = `${shortened.replace(/[,;:\s]+$/, '')}.`
    }
  }

  // Final cleanup of double spaces / capitalization / ending period
  out = out
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/^[,;:\-\s]+/, '')
    .trim()

  if (!out) return rawFallback(text)

  out = out[0].toUpperCase() + out.slice(1)
  if (!/[.!?…]$/.test(out)) out += '.'
  return out
}

function rawFallback(t: string): string {
  const s = t.trim()
  if (!s) return s
  return s[0].toUpperCase() + s.slice(1)
}

/**
 * Checks whether a synonym is simple enough to show to A1–B2 learners.
 */
export function isSimpleSynonym(word: string): boolean {
  const w = word.trim().toLowerCase()
  if (!w || w.length < 2 || w.length > 15) return false
  if (w.split(/\s+/).length > 2) return false
  if (HARD_SYNONYM_BLOCKLIST.has(w)) return false
  if (HARD_SUFFIX_REGEX.test(w)) return false
  return true
}

/**
 * Cleans and simplifies a list of synonyms to plain everyday A1–B2 words.
 */
export function simplifySynonyms(list: string[], excludeWord = ''): string[] {
  const exclude = excludeWord.trim().toLowerCase()
  const out: string[] = []
  const seen = new Set<string>()
  for (const item of list) {
    const clean = item.trim().toLowerCase()
    if (!clean || clean === exclude) continue
    const replaced = WORD_MAP[clean] ?? clean
    // Keep synonym chips clean: never turn a blocked word into a multi-word gloss phrase
    if (replaced !== clean && replaced.split(/\s+/).length > 1) continue
    if (!isSimpleSynonym(replaced)) continue
    if (seen.has(replaced) || replaced === exclude) continue
    seen.add(replaced)
    out.push(replaced)
    if (out.length >= 4) break
  }
  return out
}

/**
 * True if the text looks overly academic/hard (contains rare long words or dictionary jargon).
 */
export function looksHardToRead(text: string): boolean {
  const words = text.toLowerCase().match(/[a-z]+/g) ?? []
  if (words.length === 0) return false
  let hardCount = 0
  for (const w of words) {
    if (w in WORD_MAP || HARD_SUFFIX_REGEX.test(w) || w.length >= 13) {
      hardCount++
    }
  }
  return hardCount >= 2 || (words.length <= 8 && hardCount >= 1)
}

/**
 * Main entry point: turns any English definition into easy A1–B2 language.
 */
export function toEasyEnglish(
  rawDefinition: string,
  targetLevel: CefrLevel,
  partOfSpeech?: string,
): string {
  if (!rawDefinition) return ''

  let text = cleanNoise(rawDefinition)
  // For C1/C2, preserve precise nuance and richer vocabulary while still cleaning noise
  if (targetLevel === 'C1' || targetLevel === 'C2') {
    const labelClean = PHRASE_RULES[0]
    text = text.replace(labelClean[0], labelClean[1])
    return trimToLevel(text, targetLevel)
  }

  for (const [pattern, replacement] of PHRASE_RULES) {
    text = text.replace(pattern, replacement)
  }
  text = replaceSingleWords(text)

  // Make verb glosses friendly for learners ("To ..." at start)
  if (
    partOfSpeech === 'verb' &&
    /^[a-z]/i.test(text) &&
    !/^(to |when |used |past |present |making |being |not |about |of |in |on |at |for |full |having |showing |like )/i.test(text)
  ) {
    const first = text.split(/\s+/)[0].toLowerCase()
    if (!first.endsWith('ing') && !first.endsWith('ed')) {
      text = `to ${text[0].toLowerCase()}${text.slice(1)}`
    }
  }

  // Smooth article agreement ("a easy" -> "an easy", "an large" -> "a large")
  text = text
    .replace(/\b(a) ([aeiou][a-z]*)/gi, (_, a, w) =>
      /^(uni|use|usu|one|eur)/i.test(w) ? `${a} ${w}` : `${a === 'A' ? 'An' : 'an'} ${w}`,
    )
    .replace(/\b(an) ([bcdfghjklmnpqrstvwxyz][a-z]*)/gi, (_, an, w) =>
      /^(hour|honest|heir|honor)/i.test(w) ? `${an} ${w}` : `${an === 'An' ? 'A' : 'a'} ${w}`,
    )
    // Remove accidental duplicate adjacent words/phrases (e.g. "small small river", "very very big")
    .replace(/\b([a-z]+)\s+\1\b/gi, '$1')
    .replace(/\b(short|long) time length of time\b/gi, '$1 time')
    .replace(/\bshake,\s*shake slightly,\s*or shake\b/gi, 'shake slightly')
    .replace(/\b(\w+)\s+or\s+(\w+)\s+\1\b/gi, '$2 $1')
    .replace(/\b(\w+),\s*or\s+\1\b/gi, '$1')
    .replace(/\bfull of a feeling of\b/gi, 'feeling')
    .replace(/\bwhen you (\w+)ing\b/gi, 'when you $1')
    .replace(/\babout when you\b/gi, 'about')
    .replace(/\s{2,}/g, ' ')

  const simplified = trimToLevel(text, targetLevel)
  return simplified
}

/**
 * Returns true if a dictionary definition is circular (just repeats the target word)
 * or too cryptic/short to help a learner understand it.
 */
export function isUnhelpfulDefinition(definition: string, targetWord: string): boolean {
  const def = definition.toLowerCase().trim()
  const w = targetWord.toLowerCase().trim()
  if (def.length < 10) return true
  const wordCount = def.split(/\s+/).length
  if (wordCount <= 1) return true
  // Skip bare cross-references and morphological redirects
  if (
    /^(see |see also|compare |synonym of|antonym of|alternative (?:spelling|form) of|another (?:word|name|term) for|variant of|misspelling of|abbreviation of|acronym of|clipping of|contraction of|diminutive of|plural of|past tense of|past participle of|present participle of|inflection of|third-person)/.test(
      def,
    )
  ) {
    return true
  }
  // e.g. "A shallow part of an otherwise deep body of water." or circular "To <word> something"
  if (w.length >= 4 && new RegExp(`^(?:a|an|the|to)\\s+${w}(?:\\s|$|\\.)`, 'i').test(def)) return true
  if (def === `a ${w}.` || def === `to ${w}.`) return true
  // Reject glosses that only say "in a <word-root> way" or "relating to <word-root>"
  if (w.length >= 5) {
    const stem = w.slice(0, Math.max(4, w.length - 3))
    if (
      wordCount <= 6 &&
      new RegExp(`^(?:relating to|pertaining to|about|like|full of|in a|the quality of being)\\b.*\\b${stem}`, 'i').test(def)
    ) {
      return true
    }
  }
  return false
}
