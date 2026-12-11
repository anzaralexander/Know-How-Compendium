// Search engine for Know-How Shortcuts.
// Shared by the website (browser) and the test runner (Node), so the tests
// measure exactly what students get.
//
// Rules (see the V4 plan, "Search relevance"):
//  1. Normalize: lowercase, strip accents, apostrophes and punctuation.
//  2. Drop filler words; intent words (learn, fix, build...) are optional.
//  3. Expand each word with its synonym group.
//  4. Whole-word matching with light stemming; prefix only on the last word;
//     one typo allowed for words of 5+ letters.
//  5. Every remaining word must match (AND). If nothing matches, offer
//     "closest matches" that share most of the words.
//  6. Score x type boost x priority boost.
//  7. Entries whose title or an alias is exactly the query rank higher.
(function (root) {
  const MiniSearch = (typeof module !== 'undefined' && module.exports)
    ? require('../vendor/minisearch.js')
    : root.MiniSearch;

  const STOP = new Set(('a an the my i me im to how do does did can could should what whats which who ' +
    'is are was be has have it its of and or in on at for with from by about want need some any ' +
    'please way best good new your you we our this that there not dont wont cant isnt doesnt').split(' '));
  const OPTIONAL = new Set(('learn learning fix fixing build building find finding make making get ' +
    'getting use using start starting help tips tip guide basics beginner become').split(' '));

  const TYPE_BOOST = { 'Quick Guide': 1.3, 'Learning Path': 1.2, 'Field Guide': 1.1, 'Resource': 1.0, 'Discovery': 1.0 };
  const PRIORITY_BOOST = { '1': 1.2, '2': 1.0, '3': 0.85 };

  function normalize(text) {
    return String(text || '')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[’'`]/g, '')
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9+#]+/g, ' ')
      .trim();
  }

  function stem(t) {
    if (t.length > 4 && t.endsWith('ies')) return t.slice(0, -3) + 'y';
    if (t.length > 5 && t.endsWith('ing')) return t.slice(0, -3);
    if (t.length > 5 && t.endsWith('ers')) return t.slice(0, -3);
    if (t.length > 5 && t.endsWith('er')) return t.slice(0, -2);
    if (t.length > 4 && /(ss|x|ch|sh)es$/.test(t)) return t.slice(0, -2);
    if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) return t.slice(0, -1);
    return t;
  }

  function tokenize(text) {
    return normalize(text).split(' ').filter(Boolean);
  }

  const FIELDS = ['title', 'aliases', 'url_label', 'summary', 'steps_text', 'extra'];
  const BOOST = { title: 10, aliases: 8, url_label: 4, summary: 3, steps_text: 1.5, extra: 1 };

  function buildIndex(entries, synonymRows, fieldDetails) {
    const details = new Map((fieldDetails || []).map(d => [d.id, d]));
    const synonyms = new Map();
    const phrases = [];
    for (const row of synonymRows || []) {
      const raw = String(row.group || '').split(';').map(w => normalize(w)).filter(Boolean);
      const single = raw.find(w => !w.includes(' '));
      // Multi-word members ("artificial intelligence") are rewritten to a
      // one-word member of the same group before searching.
      for (const w of raw) if (w.includes(' ') && single) phrases.push([w, single]);
      const group = raw.filter(w => !w.includes(' ')).map(stem);
      for (const w of group) synonyms.set(w, Array.from(new Set([...(synonyms.get(w) || []), ...group])));
    }
    const docs = entries
      .filter(e => (e.status || 'Published') === 'Published')
      .map(e => {
        const d = details.get(e.id) || {};
        return {
          id: e.id,
          type: e.type,
          priority: e.priority,
          title: e.title,
          aliases: e.aliases,
          url_label: e.url_label === 'Starting reference' ? '' : e.url_label,
          summary: e.summary,
          steps_text: [e.first_step, e.steps].join(' '),
          extra: [e.topic, d.tools, d.actual_work].join(' '),
        };
      });
    const ms = new MiniSearch({
      fields: FIELDS,
      storeFields: ['type', 'priority', 'title'],
      tokenize: text => tokenize(text),
      processTerm: term => {
        const t = stem(term);
        return STOP.has(term) ? null : t;
      },
      searchOptions: { boost: BOOST },
    });
    ms.addAll(docs);
    phrases.sort((a, b) => b[0].length - a[0].length);
    return { ms, synonyms, phrases, byId: new Map(entries.map(e => [e.id, e])) };
  }

  function boostDoc(id, term, stored) {
    return (TYPE_BOOST[stored.type] || 1) * (PRIORITY_BOOST[stored.priority] || 1);
  }

  function termQuery(index, word, isLast, fuzzy, prefix = true) {
    const s = stem(word);
    const alts = index.synonyms.get(s) || [s];
    // Swapped neighbor letters are one slip, not two ("pyhton" is "python").
    const swaps = fuzzy && s.length >= 5 ? [...Array(s.length - 1).keys()].map(i => s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2)) : [];
    return {
      combineWith: 'OR',
      queries: alts.concat(swaps.filter(w => !alts.includes(w))),
      // Prefix matching on the last word helps while typing ("electri" finds electrical).
      prefix: t => prefix && isLast && t.length >= 4,
      // Typo tolerance is only used when the exact search finds nothing.
      fuzzy: t => (!fuzzy || swaps.includes(t) ? false : t.length >= 8 ? 2 : t.length >= 5 ? 1 : false), // two-letter slips only on long words, so "pirate" is not read as "plate"
    };
  }

  // Returns { mode: 'all' | 'closest' | 'none' | 'empty', results: [{id, score, ...}] }
  // Words that mean "show me what's here" rather than a topic.
  const NAVIGATION = new Set(['help', 'home', 'menu', 'start', 'browse', 'topics', 'categories', 'everything', 'what can i do', 'what is this']);

  function closest(index, required, opts) {
    const need = Math.ceil(required.length / 2);
    const orResults = index.ms.search(
      { combineWith: 'OR', queries: required.map((w, i) => termQuery(index, w, i === required.length - 1)) }, opts)
      .filter(r => {
        const matched = new Set(r.queryTerms.map(stem));
        let hits = 0;
        for (const w of required) {
          const alts = index.synonyms.get(stem(w)) || [stem(w)];
          if (alts.some(a => matched.has(a) || [...matched].some(m => m.startsWith(a)))) hits++;
        }
        return hits >= need;
      });
    return orResults;
  }

  function hasPhrase(e, phrase) {
    if (!e) return false;
    return [e.title, ...String(e.aliases || '').split(';')]
      .some(t => ' ' + tokenize(t).filter(w => !STOP.has(w)).join(' ') + ' ' === phrase);
  }

  function search(index, query) {
    if (NAVIGATION.has(normalize(query).trim())) return { mode: 'navigate', results: [] };
    let q = ' ' + normalize(query) + ' ';
    for (const [phrase, word] of index.phrases || []) q = q.split(' ' + phrase + ' ').join(' ' + word + ' ');
    const words = tokenize(q).filter(w => !STOP.has(w));
    if (!words.length) return { mode: 'empty', results: [] };
    let required = words.filter(w => !OPTIONAL.has(w));
    const optional = words.filter(w => OPTIONAL.has(w));
    if (!required.length) { required = optional.slice(); }
    const opts = { boost: BOOST, boostDocument: boostDoc };

    const andQuery = (fuzzy, prefix) => ({
      combineWith: 'AND',
      queries: required.map((w, i) => termQuery(index, w, i === required.length - 1, fuzzy, prefix)),
    });
    // Whole words first. Only widen to word starts (and then typos) when that finds too little,
    // so "invest" does not pull in "investigation" when real investing entries exist.
    let results = index.ms.search(andQuery(false, false), opts);
    // If entries contain every word, including softer ones like "start" or "fix", rank those first.
    if (optional.length && required !== optional) {
      const all = index.ms.search({ combineWith: 'AND', queries: words.map((w, i) => termQuery(index, w, i === words.length - 1, false, false)) }, opts);
      if (all.length >= 1) {
        const top = new Set(all.map(r => r.id));
        results = [...all.map(r => ({ ...r, score: r.score * 2 })), ...results.filter(r => !top.has(r.id))];
      }
    }
    if (results.length < 3) {
      const widened = index.ms.search(andQuery(false, true), opts);
      if (widened.length > results.length) results = widened;
    }
    // Typo tolerance is a guess ("pirate" also looks like "plate"), so results found only that way are labeled as closest matches, never as the best match.
    let fuzzyOnly = false;
    if (!results.length) { results = index.ms.search(andQuery(true, true), opts); fuzzyOnly = results.length > 0; }
    if (results.length) {
      if (optional.length && required !== optional) {
        // Optional words raise the score of entries that also contain them.
        const extra = new Map(index.ms.search({ combineWith: 'OR', queries: optional.map(w => termQuery(index, w, false)) }, opts)
          .map(r => [r.id, r.score]));
        results = results
          .map(r => ({ ...r, score: r.score + 0.5 * (extra.get(r.id) || 0) }))
          .sort((a, b) => b.score - a.score);
      }
      // Very few exact matches: add the closest partial matches after them so a student
      // still sees alternatives (e.g. "flat tire" shows the bike guide and the car guide).
      if (results.length < 3 && required.length >= 2) {
        const have = new Set(results.map(r => r.id));
        results = results.concat(closest(index, required, opts).filter(r => !have.has(r.id)).slice(0, 5));
      }
      // An entry whose title or one of its aliases is exactly what the student typed
      // ("mechanic", "civil engineer", "which engineering major") is a direct answer:
      // rank it above entries that only match the words loosely or through stemming.
      const phrase = ' ' + words.join(' ') + ' ';
      results = results
        .map(r => (hasPhrase(index.byId.get(r.id), phrase) ? { ...r, score: r.score * 1.5 } : r))
        .sort((a, b) => b.score - a.score);
      return { mode: fuzzyOnly ? 'closest' : 'all', results: fuzzyOnly ? results.slice(0, 10) : results };
    }
    if (required.length >= 2) {
      const orResults = closest(index, required, opts);
      if (orResults.length) return { mode: 'closest', results: orResults.slice(0, 10) };
    }
    return { mode: 'none', results: [] };
  }

  // Curated "Which do you mean?" choices (data/choices.csv) for searches known to have more than
  // one goal. Only an exact match of the whole normalized search triggers them, so a specific
  // search such as "check engine light" is never caught by the broad "car" choices.
  function buildChoices(rows, index) {
    const split = s => String(s || '').split(';').map(x => x.trim()).filter(Boolean);
    const map = new Map();
    for (const row of rows || []) {
      const ids = split(row.ids).filter(id => !index || index.byId.has(id));
      if (!row.choice || !ids.length) continue;
      for (const w of split(row.search).map(x => normalize(x)).filter(Boolean)) {
        if (!map.has(w)) map.set(w, []);
        map.get(w).push({ label: row.choice, ids });
      }
    }
    return map;
  }
  const choicesFor = (map, q) => (map && map.get(normalize(q))) || null;

  const api = { buildIndex, search, normalize, stem, tokenize, buildChoices, choicesFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KnowHowSearch = api;
})(this);
