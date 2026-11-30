// Text helpers for the chat assistant: turning questions and website text into comparable
// words, and website text into short plain answers.

// Words that say nothing about the topic of a question.
const STOPWORDS = new Set(
  `a an the and or but if of to in on at by for with from as into onto over under about above after before between
   is are was were be been being am do does did done doing have has had having
   i me my mine myself we us our ours you your yours yourself he him his she her it its they them their this that
   these those there here what which who whom whose when where why how can could would should will shall may might must
   want wanna wish need needs like know knowing tell telling please pls plz kindly give show get got let lets
   any some all more most much many very also just so than then too not no yes only same such each other both few during while
   information info details detail regarding related something anything everything thing things way ways
   im ive id dont doesnt isnt arent cant wont looking look see find out offer offers offered provide provides
   provided available hatsoff hatsoffs company academy centre center
   whats wheres whos hows thats theres youre theyre were weve`.split(/\s+/)
);

// Words the website uses for a topic, and other words a visitor may use for it. A visitor's
// word also finds the website's words (weight 0.6), never the other way round, so a common
// word like "training" doesn't drag in every page that mentions a "program".
const SYNONYM_GROUPS = [
  [['accommodation', 'stay', 'residency', 'hotel', 'suite'],
    ['staying', 'hostel', 'lodging', 'lodge', 'boarding', 'dorm', 'dormitory', 'residence', 'housing', 'sleep', 'bed', 'guesthouse', 'room']],
  [['food', 'vegetarian'], ['meal', 'mess', 'canteen', 'dining', 'lunch', 'dinner', 'breakfast', 'cuisine', 'eat']],
  [['gymnasium'], ['gym', 'fitness', 'workout', 'exercise']],
  [['simulator', 'simulation', 'ffs', 'fms', 'ftd'], ['sim', 'simulate']],
  [['training', 'course'], ['program', 'programme', 'class', 'train', 'learn', 'learning', 'curriculum', 'syllabus', 'module']],
  [['certificate', 'certification'], ['certified', 'approval', 'approved', 'accreditation', 'accredited', 'licence', 'license', 'regulator']],
  [['customer'], ['client', 'operator', 'airforce', 'army', 'navy', 'coast', 'guard', 'defence', 'defense']],
  [['photo', 'gallery'], ['picture', 'image', 'pic', 'album', 'photograph']],
  [['video'], ['film', 'movie', 'clip', 'youtube']],
  [['news', 'new'], ['latest', 'update', 'announcement', 'recent']],
  [['director', 'board'], ['management', 'leadership', 'chairman', 'md']],
  [['promoter', 'joint', 'venture'], ['own', 'owner', 'ownership', 'founder', 'partner', 'parent', 'shareholder']],
  [['facility', 'infrastructure'], ['campus', 'building', 'equipment', 'amenity']],
  [['weapon', 'tactical'], ['combat', 'gunnery', 'military', 'armed']],
  [['operational', 'utility'], ['mission', 'rescue', 'sling', 'winch', 'sar']],
  [['ground'], ['theory', 'classroom', 'cbt', 'lecture']],
  [['flying', 'flight'], ['fly', 'pilot']],
  [['technology'], ['tech']],
  [['route', 'map'], ['direction', 'locate', 'location']],
  // The privacy policy page (see PRIVACY in answer.js)
  [['privacy', 'personal'], ['gdpr', 'dpdp', 'confidential', 'confidentiality']],
  [['security', 'secure', 'encrypted'], ['safe', 'protect', 'protected', 'protection', 'hack', 'hacked', 'leak']],
  [['delete', 'erase'], ['remove', 'removal', 'deletion', 'erasure', 'forget', 'unsubscribe']],
];

/** Lowercase words of a text, without punctuation (keeps numbers and words like "mi-17"). */
export function words(text) {
  return (
    String(text || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[’'`]/g, '')
      .match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) || []
  );
}

/** A rough word stem, so that "simulators" finds "simulator" and "facilities" "facility". */
export function stem(word) {
  if (word.length <= 3 || /\d/.test(word)) return word;
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith('sses')) return word.slice(0, -2);
  if (word.endsWith('s') && !/(ss|us|is)$/.test(word)) return word.slice(0, -1);
  return word;
}

const SYNONYMS = new Map();
const SITE_WORDS = new Set();
for (const [site, visitor] of SYNONYM_GROUPS) {
  const siteStems = [...new Set(site.map(stem))];
  siteStems.forEach((w) => SITE_WORDS.add(w));
  for (const w of [...site, ...visitor].map(stem)) SYNONYMS.set(w, [...new Set([...(SYNONYMS.get(w) || []), ...siteStems])]);
}

/** The topic words of a text (no stopwords), stemmed. */
export function terms(text) {
  return words(text)
    .filter((w) => !STOPWORDS.has(w) && (w.length > 1 || /\d/.test(w)))
    .map(stem);
}

/**
 * Query terms with their weights. The visitor's own words count 1. A word the website doesn't
 * use ("gym") also finds the website's words for it ("gymnasium") at 0.8; a word the website
 * does use ("FTD") finds related ones ("FFS", "simulator") only a little, at 0.3.
 * `concepts` lists, for each of the visitor's words, the terms that answer it.
 */
export function expand(queryTerms) {
  const weights = new Map();
  const concepts = [];
  for (const t of queryTerms) {
    weights.set(t, 1);
    const same = SYNONYMS.get(t) || [];
    const own = SITE_WORDS.has(t);
    for (const s of same) if (!weights.has(s)) weights.set(s, own ? 0.3 : 0.8);
    concepts.push(new Set(own ? [t] : [t, ...same]));
  }
  weights.concepts = concepts;
  return weights;
}

/** Website text without formatting marks: **bold**, *italic*, [text](link) and "- " list marks. */
export function plain(text) {
  return String(text || '')
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, '$1')
    .replace(/\*\*\*([^*\n]+?)\*\*\*/g, '$1')
    .replace(/\*\*([^*\n]+?)\*\*/g, '$1')
    .replace(/\*([^*\s](?:[^*\n]*[^*\s])?)\*/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/** Splits website text into paragraphs and list lines ("- item", "1. item"). */
export function paragraphsAndPoints(text) {
  const paragraphs = [];
  const points = [];
  for (const block of plain(text).split(/\n\s*\n/)) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const prose = [];
    for (const line of lines) {
      const item = /^(?:[-•*]|\d+[.)])\s+(.*)$/.exec(line);
      if (item) points.push(item[1]);
      else prose.push(line);
    }
    if (prose.length) paragraphs.push(prose.join(' '));
  }
  return { paragraphs, points };
}

/** At most `max` characters, ending at a sentence or word boundary. */
export function snippet(text, max = 380) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sentence = cut.lastIndexOf('. ');
  if (sentence > max * 0.5) return cut.slice(0, sentence + 1);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:\s]+$/, '')}…`;
}

// Words kept in capitals when a heading written in capitals is shown in normal case.
const ACRONYMS = new Set(['hatsoff', 'hal', 'cae', 'dgca', 'easa', 'fms', 'ffs', 'ftd', 'wsi', 'roro', 'ceo', 'alh', 'ppl', 'cpl', 'atpl', 'cbt', 'iaf', 'ifr', 'vfr', 'nvg']);

/** "TRAINING FACILITIES & INFRASTRUCTURE" → "Training facilities & infrastructure". Other text is kept. */
export function niceHeading(text) {
  const t = plain(text);
  if (!t || t !== t.toUpperCase() || !/[A-Z]{3}/.test(t)) return t;
  const lower = t.toLowerCase().replace(/[a-z0-9]+/g, (w) => (ACRONYMS.has(w) ? w.toUpperCase() : w));
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}
