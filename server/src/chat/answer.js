// How the chat assistant answers a question, using only the website's content (see
// knowledge.js). No outside service is involved: it matches the question's words, and
// words that mean the same, against every visible page and answers from the best one.
//
// Kinds of answer:
//   page      one page: a short text, its main points and a link to the page
//   list      several matching pages (e.g. all training courses), each with a link
//   contact   contact details, or the address and route map
//   handoff   prices, bookings, "call me": the team will get back to the visitor
//   smalltalk hello / thank you
//   none      nothing matched: the question is passed to the team
import { expand, snippet, terms, words } from './text.js';

const MAX_POINTS = 6;
const MIN_SCORE = 2; // below this, a page doesn't really match
const STRONG_SCORE = 8; // a page clearly about the question
const FIELD_WEIGHTS = { title: 6, heading: 3, meta: 2, body: 1 };

const GREETINGS = new Set(['hi', 'hii', 'hello', 'hey', 'hiya', 'namaste', 'greeting', 'morning', 'afternoon', 'evening', 'good', 'there']);
const THANKS = new Set(['thank', 'thanks', 'thx', 'ty', 'cheer', 'great', 'awesome', 'ok', 'okay', 'cool', 'nice', 'perfect', 'bye', 'goodbye', 'fine', 'got', 'it']);
const HUMAN = ['call me', 'call back', 'callback', 'talk to someone', 'speak to someone', 'talk to a', 'speak to a', 'speak with', 'talk with', 'human', 'real person', 'representative', 'agent'];
const PRICE = ['price', 'prices', 'pricing', 'cost', 'costs', 'fee', 'fees', 'charges', 'quote', 'quotation', 'tariff', 'payment', 'discount', 'expensive', 'cheap', 'afford'];
const BOOKING = ['book', 'booking', 'bookings', 'enrol', 'enroll', 'enrolment', 'enrollment', 'admission', 'admissions', 'apply', 'register', 'registration', 'join', 'slot', 'slots', 'batch', 'batches', 'seat', 'seats', 'schedule', 'dates'];
const CAREERS = ['job', 'jobs', 'career', 'careers', 'vacancy', 'vacancies', 'hiring', 'recruitment', 'openings', 'internship', 'resume', 'cv'];
const CONTACT = ['contact', 'phone', 'telephone', 'email', 'e-mail', 'fax', 'whatsapp', 'enquiry', 'inquiry', 'mobile'];
const CONTACT_PHRASES = ['phone number', 'contact number', 'call you', 'get in touch'];
const LOCATION = ['where', 'address', 'located', 'location', 'directions', 'direction', 'route', 'map', 'situated', 'reach', 'nearest', 'airport'];
const ABOUT = ['who are you', 'what is hatsoff', 'about hatsoff', 'about you', 'about yourself', 'about your company', 'about the company',
  'about the academy', 'what do you do', 'who owns', 'who own', 'owned by', 'joint venture'];
const COURSE_WORDS = new Set(['training', 'course', 'program', 'programme', 'class', 'train', 'learn', 'learning', 'curriculum', 'syllabus', 'module', 'pilot', 'helicopter', 'type']);
// Questions about the visitor's own data, answered from the privacy policy: a privacy word
// ("cookies", "GDPR"), or "my email / my phone / my data…" with what is done with it.
const PRIVACY = ['privacy', 'gdpr', 'dpdp', 'cookie', 'cookies', 'consent', 'confidential', 'confidentiality', 'unsubscribe'];
const PRIVACY_PHRASES = ['personal data', 'personal information', 'personal details', 'data protection'];
const MY_DATA = ['my data', 'my details', 'my information', 'my info', 'my email', 'my e-mail', 'my phone', 'my number', 'my mobile', 'my contact', 'my personal'];
const HANDLING = ['use', 'used', 'using', 'share', 'shared', 'sharing', 'sell', 'sold', 'store', 'stored', 'save', 'saved', 'keep', 'kept',
  'delete', 'deleted', 'remove', 'removed', 'erase', 'forget', 'protect', 'protected', 'safe', 'secure', 'see', 'access', 'collect',
  'collected', 'need', 'why', 'happen', 'happens', 'do', 'does', 'did'];

const fill = (text, email) => String(text || '').replace(/\{email\}/g, email || 'your email address');
const tf = (n) => (n ? 1 + Math.log(n) : 0);

function scoreDoc(doc, weights, idf) {
  let score = 0;
  for (const [t, w] of weights) {
    if (!doc.allTerms.has(t)) continue;
    let s = 0;
    for (const [field, fw] of Object.entries(FIELD_WEIGHTS)) s += fw * tf(doc.counts[field].get(t) || 0);
    score += w * idf(t) * s;
  }
  // Pages that match more of what the visitor asked about come first. The home page sums up
  // the other pages, so the page about the topic itself wins over it.
  const concepts = weights.concepts || [];
  const matched = concepts.filter((c) => [...c].some((t) => doc.allTerms.has(t))).length;
  const coverage = concepts.length ? 0.5 + (0.5 * matched) / concepts.length : 1;
  return score * coverage * (doc.slug === 'home' ? 0.5 : 1);
}

function scoreSection(section, weights, idf) {
  let score = 0;
  for (const [t, w] of weights) score += w * idf(t) * tf(section.terms.get(t) || 0);
  return score;
}

/** The visitor's words include every word of the page title ("flying training", "accommodation"). */
function namesTitle(doc, queryTerms) {
  const title = terms(doc.title);
  return title.length > 0 && title.every((t) => queryTerms.includes(t));
}

// "Our Customers" → "our customers"; "Facilities" → "our Facilities page".
const pageName = (doc) => (/^our\s/i.test(doc.title) ? doc.title.toLowerCase() : `our ${doc.title} page`);
const pageLink = (doc) => ({
  label: doc.slug === 'home' ? 'Go to the home page' : /^our\s/i.test(doc.title) ? `See ${doc.title.toLowerCase()}` : `Open the ${doc.title} page`,
  url: doc.url,
});

function contactPage(kb) {
  return kb.docs.find((d) => d.types.has('contact'));
}

/**
 * The privacy policy: the page the chat links to under its privacy note (chat_privacy_url),
 * else the page called privacy-policy. It only answers questions about personal data: its
 * text mentions email, phone numbers, the route map…, which other questions are not about.
 */
function privacyPage(kb) {
  const url = (kb.settings.chat_privacy_url || '').trim().replace(/[?#].*$/, '').replace(/(.)\/$/, '$1');
  return kb.byUrl.get(url) || kb.bySlug.get('privacy-policy') || null;
}

function teamContacts(kb) {
  return kb.contact.filter((c) => c.kind === 'phone' || c.kind === 'email').slice(0, 4);
}

// ---------------------------------------------------------------- answers
function pageReply(kb, doc, weights) {
  if (doc.types.has('contact')) return contactReply(kb);
  if (doc.types.has('map') && !doc.sections.length) return locationReply(kb);

  const ranked = doc.sections.map((s, i) => ({ s, i, score: scoreSection(s, weights, kb.idf) }));
  const top = ranked.reduce((a, b) => (b.score > a.score ? b : a), ranked[0]);
  let text = '';
  let points = [];
  if (top && top.score > 0) {
    text = top.s.text || (top.s.heading ? `${top.s.heading}:` : '');
    points = [...top.s.points];
    // Sections without a heading right after it continue it (e.g. a second list of facilities).
    for (const next of doc.sections.slice(top.i + 1)) {
      if (next.heading || points.length >= MAX_POINTS + 1) break;
      points.push(...next.points);
    }
  } else {
    points = doc.sections.flatMap((s) => s.points);
  }
  if (!text) text = doc.intro;
  if (!text && doc.galleryCount) text = `Our ${doc.title} has ${doc.galleryCount} photos.`;
  if (!text && doc.types.has('video')) text = `You can watch our videos on the ${doc.title} page.`;
  if (!text) text = `Have a look at ${pageName(doc)}:`;
  return {
    outcome: 'page',
    answerSlug: doc.slug,
    answerTitle: doc.title,
    reply: {
      kind: 'page',
      title: doc.title,
      text: snippet(text),
      points: points.slice(0, MAX_POINTS).map((p) => snippet(p, 160)),
      more: Math.max(0, points.length - MAX_POINTS),
      links: [pageLink(doc)],
    },
  };
}

function listReply(kb, docs, text, title) {
  return {
    outcome: 'list',
    answerTitle: title || docs.map((d) => d.title).join(', '),
    reply: {
      kind: 'list',
      text,
      items: docs.map((d) => ({ title: d.title, text: d.description, url: d.url })),
    },
  };
}

function contactReply(kb, text = 'You can reach us here:', title = 'Contact details') {
  const page = contactPage(kb);
  return {
    outcome: 'contact',
    answerSlug: page?.slug,
    answerTitle: title,
    reply: { kind: 'contact', text, contact: kb.contact, links: page ? [pageLink(page)] : [] },
  };
}

function locationReply(kb) {
  const map = kb.docs.find((d) => d.types.has('map'));
  const page = contactPage(kb);
  const links = [];
  if (map) links.push({ label: `See the ${map.title.toLowerCase()}`, url: map.url });
  if (page) links.push(pageLink(page));
  return {
    outcome: 'contact',
    answerSlug: map?.slug,
    answerTitle: 'Address and route map',
    reply: { kind: 'contact', text: "You'll find us here:", contact: kb.contact.filter((c) => c.kind === 'address'), links },
  };
}

function handoffReply(kb, email, intro, reason, related) {
  const page = contactPage(kb);
  const links = [];
  if (related) links.push(pageLink(related));
  if (page && page !== related) links.push(pageLink(page));
  return {
    outcome: 'handoff',
    answerSlug: related?.slug,
    answerTitle: reason,
    reply: {
      kind: 'handoff',
      text: [intro, fill(kb.settings.chat_handoff || 'Our team will get in touch with you at {email}.', email)].filter(Boolean).join(' '),
      contact: teamContacts(kb),
      links,
    },
  };
}

function noAnswer(kb, email) {
  const page = contactPage(kb);
  return {
    outcome: 'none',
    reply: {
      kind: 'none',
      text: fill(kb.settings.chat_no_answer || "I couldn't find that on our website. Our team will reply to {email}.", email),
      contact: teamContacts(kb),
      links: page ? [pageLink(page)] : [],
    },
  };
}

// ---------------------------------------------------------------- choosing
/**
 * Answers one question. `slug` (from a suggestion button) answers from that page directly.
 * Returns { outcome, answerSlug, answerTitle, reply } — `reply` is what the visitor sees.
 */
export function answerQuestion(kb, question, { slug, email } = {}) {
  const q = ` ${words(question).join(' ')} `;
  const ws = words(question);
  const has = (list) => list.some((w) => ws.includes(w));
  const phrase = (list) => list.some((p) => q.includes(` ${p} `));
  const queryTerms = terms(question);
  const weights = expand(queryTerms);

  let result;
  const direct = slug && kb.bySlug.get(slug);
  const privacy = privacyPage(kb);
  const scored = kb.docs
    .filter((doc) => doc !== privacy)
    .map((doc) => ({ doc, score: scoreDoc(doc, weights, kb.idf) }))
    .sort((a, b) => b.score - a.score);
  const best = scored[0];

  if (direct) {
    result = pageReply(kb, direct, weights);
  } else {
    const strong = best && best.score >= STRONG_SCORE;
    // A page clearly about something other than contacting us (e.g. "where can I stay?").
    const topical = strong && !best.doc.types.has('contact') && !best.doc.types.has('map');
    // A page the visitor named, offered next to a "we'll contact you" answer ("price of flying training").
    const related = strong && best.doc.slug !== 'home' && namesTitle(best.doc, queryTerms) ? best.doc : null;
    const onlyTalk = queryTerms.every((t) => GREETINGS.has(t) || THANKS.has(t));

    if (phrase(HUMAN)) {
      result = handoffReply(kb, email, '', 'Asked to be contacted', related);
    } else if (has(PRICE)) {
      result = handoffReply(kb, email, 'Prices depend on the course and the helicopter type.', 'Asked about prices', related);
    } else if (has(BOOKING)) {
      result = handoffReply(kb, email, "We'd be glad to plan your training.", 'Wants to book training', related);
    } else if (privacy && (has(PRIVACY) || phrase(PRIVACY_PHRASES) || (phrase(MY_DATA) && has(HANDLING)))) {
      // "What do you do with my phone number?", "Do you use cookies?"
      result = pageReply(kb, privacy, weights);
    } else if (has(CAREERS)) {
      result = contactReply(kb, 'For jobs at HATSOFF, please get in touch with us:', 'Jobs');
    } else if (has(LOCATION) && !topical) {
      result = locationReply(kb);
    } else if ((has(CONTACT) || phrase(CONTACT_PHRASES)) && !topical) {
      result = contactReply(kb);
    } else if (phrase(ABOUT) && !topical) {
      // "Who are you?", "What is HATSOFF?": the page about the joint venture.
      const about = expand(terms('joint venture HAL CAE promoter'));
      const page = kb.docs.map((doc) => ({ doc, score: scoreDoc(doc, about, kb.idf) })).sort((a, b) => b.score - a.score)[0];
      if (page && page.score > 0) result = pageReply(kb, page.doc, about);
    } else if (onlyTalk) {
      const hello = queryTerms.length === 0 || queryTerms.some((t) => GREETINGS.has(t));
      result = {
        outcome: 'smalltalk',
        answerTitle: hello ? 'Greeting' : 'Thanks',
        reply: {
          kind: 'smalltalk',
          text: hello
            ? `Hello! ${kb.settings.chat_ask_help || 'How can I help you today?'}`
            : "You're welcome! Is there anything else I can help you with?",
        },
      };
    } else if (queryTerms.length && queryTerms.every((t) => COURSE_WORDS.has(t)) && kb.menus.subnav_training?.length) {
      // "Which training courses do you offer?": the courses, in the order of the training tabs.
      const docs = kb.menus.subnav_training.map((n) => kb.byUrl.get(n.url)).filter(Boolean);
      result = docs.length ? listReply(kb, docs, 'These are our training courses:', 'Training courses') : null;
    }

    if (!result) {
      if (!best || best.score < MIN_SCORE) {
        result = noAnswer(kb, email);
      } else {
        const close = scored.filter((x) => x.score >= Math.max(MIN_SCORE, best.score * 0.75));
        result =
          close.length >= 2 && !namesTitle(best.doc, queryTerms)
            ? listReply(kb, close.slice(0, 5).map((x) => x.doc), 'I found these pages about that:')
            : pageReply(kb, best.doc, weights);
      }
    }
  }

  // Buttons for what to ask next: other good matches first, then the usual suggestions.
  const answered = new Set([result.answerSlug, ...(result.reply.items || []).map((i) => i.url.replace(/^\//, '') || 'home')]);
  const next = [];
  if (result.outcome === 'page' && best && !direct && result.answerSlug !== privacy?.slug) {
    for (const x of scored.slice(0, 3)) {
      if (x.doc.slug !== result.answerSlug && x.score >= Math.max(MIN_SCORE, best.score * 0.35)) {
        next.push({ label: x.doc.title, question: `Tell me about ${x.doc.title.toLowerCase()}`, slug: x.doc.slug });
      }
    }
  }
  for (const s of kb.suggestions) {
    if (next.length >= 4) break;
    if (!(s.slug && answered.has(s.slug)) && !next.some((n) => n.slug && n.slug === s.slug)) next.push(s);
  }
  result.reply.suggestions = next.slice(0, 4);
  return result;
}

