/* Know-How Shortcuts prototype v3: search, recommendation and tests. Shared by the page and the test runner. */
(function (root) {
  // create(D) builds the finder for a set of guides. The live site calls it again after adding one-route stubs for r17 entries.
  function create(D) {
  const { TOOLS, GUIDES, DAY } = D;

  // ---- Search: match the student's own words to a guide; ask one question if it's vague. ----
  const STOP = new Set('a an the my i to how do does can what when where is are you your me of on in it its for and or with want need should would will be get getting im ive that this there way ways good best start some'.split(' '));
  const stem = w => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) ? w.slice(0, -1) : w;
  const norm = t => t.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(w => w && !STOP.has(w)).map(stem);
  function phraseIn(words, phrase) {
    const p = norm(phrase); if (!p.length) return 0;
    for (let i = 0; i + p.length <= words.length; i++) if (p.every((w, j) => words[i + j] === w)) return p.length;
    return 0;
  }
  const VOCAB = [...new Set(GUIDES.flatMap(g => g.terms.concat(...g.routes.map(r => r.terms || [])).flatMap(t => norm(t))))];
  function lev(a, b) { const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } return d[m][n]; }
  const fix = w => { if (w.length < 4 || VOCAB.includes(w)) return w; const lim = w.length >= 7 ? 2 : 1; let best = null, bd = 9; for (const v of VOCAB) { if (Math.abs(v.length - w.length) > lim) continue; const d = lev(w, v); if (d < bd) { bd = d; best = v; } } return bd <= lim ? best : w; };
  // A dollar amount typed into the search sets the budget ("fix my brakes under $100").
  const MONEY = /(?:under|less than|below|max|only|about|around|with|for|have|got)?\s*(?:\$\s?(\d+(?:\.\d\d)?)|\b(\d+)\s*(?:dollars?|bucks|usd)\b)|\b(?:under|below|less than|max|budget of|budget is|budget)\s+(\d{2,6})\b/i;
  const FILLER = new Set('determine really actually something anything thing stuff know tell kind type better easy easiest quick quickly cheap cheapest properly correctly right first own new old start started starting help please someone myself yourself professional professionally simple simply step steps tips year years month months week weeks day days hour hours minute minutes time under over just also still even very much many more less most least next last again maybe probably already always never ever every each other another same different home house today tomorrow week weekend school class teacher friend friends parent parents mom dad family thing things way ways work working idea ideas'.split(' '));
  const VSET = new Set(VOCAB);
  const known = w => VSET.has(w) || FILLER.has(w) || GENERIC.has(base(w)) || w.length < 4 || /^\d+$/.test(w) || [w.replace(/ing$/, ''), w.replace(/ing$/, 'e'), w.replace(/ed$/, ''), w.replace(/ed$/, 'e'), w.replace(/er$/, '')].some(x => VSET.has(x));
  function search(q) {
    let budget = null;
    const m = (q || '').match(MONEY);
    if (m) { budget = Math.floor(+(m[1] || m[2] || m[3])); q = q.replace(m[0], ' '); }
    const r = search0(q); r.budget = budget;
    // The guide matched, but the student named something no guide mentions ("overheating"): call it the closest match, not their shortcut.
    if (r.kind === 'guide') { const miss = r.words.filter(w => !known(w)); if (miss.length) { r.closest = true; r.missing = miss; }
      // A closest match that rests on one everyday word ("read" in "read people") is a guess, not a partial answer: show the honest no-guide message.
      // A closest match on a real topic word ("job" in "summer job") stays: a labeled partial answer helps more than nothing.
      if (r.closest) { const hit = r.words.filter(w => !miss.includes(w) && WORDS.get(r.guide) && (WORDS.get(r.guide).has(w) || WORDS.get(r.guide).has(base(w)))); if (hit.length && hit.every(w => VERB.has(w) || VERB.has(base(w)) || GENERIC.has(base(w)) || FILLER.has(w) || EVERYDAY.has(w))) return { kind: 'none', words: r.words, budget, weak: r.guide.id }; } }
    return r;
  }
  // Each guide's single words (with -ing/-ed stripped as well), and how many guides use each word.
  const base = w => w.length > 5 ? w.replace(/(ing|ed)$/, '') : w;
  const WORDS = new Map(GUIDES.map(g => [g, new Set(g.terms.flatMap(t => norm(t)).flatMap(w => [w, base(w)]))]));
  const VERB = new Set('change make fix build use get learn buy set open find create do run start stop replace repair install clean check keep put take give turn play write read sell pay grow cook drive phone computer device'.split(' '));
  const GENERIC = new Set('look looked looking see seen feel felt went goes going come came gone gave took said told tried trying thought think show want wanted like liked lot lots they them their there here where which while because about into onto from with without then than'.split(' ').map(base));
  const SINGLE = new Set(GUIDES.flatMap(g => g.terms.map(t => norm(t)).filter(t => t.length === 1).map(t => t[0]))); // short words only count when a guide uses them alone ("job", "art")
  const EVERYDAY = new Set('read see watch look help free cheap best good easy fast quick new money time'.split(' '));
  const CAREER = new Set('career careers job jobs become becom work worker salary pay major degree engineer engineering field profession apprentice apprenticeship certification certified license licensed hire hired school college program training'.split(' '));
  const DF = new Map(); WORDS.forEach(set => set.forEach(w => DF.set(w, (DF.get(w) || 0) + 1)));
  function search0(q) {
    const words = norm(q || '').map(fix);
    if (!words.length) return { kind: 'empty', words };
    const wordsB = words.map(base);
    let scored = GUIDES.map(g => ({ g, score: [...new Set(g.terms.map(t => norm(t).join(' ')))].reduce((sum, t) => sum + phraseIn(words, t), 0) })).filter(x => x.score > 0).sort((a, b) => b.score - a.score || !!a.g.converted - !!b.g.converted); // on a tie, a guide with full routes beats a one-route r17 copy
    // A how-to or fix request shouldn't land on a career Field Guide unless the student asked about a job or career.
    const career = words.some(w => CAREER.has(w) || CAREER.has(base(w)));
    if (!career && scored.some(x => x.g.type !== 'Field Guide')) scored = scored.filter(x => x.g.type !== 'Field Guide');
    if (!scored.length) {
      // No phrase matched. Try single topic words that only a few guides use ("how to weld" reaches "welding").
      // Shared verbs and device words ("change", "phone") never decide on their own; if no single guide wins, don't guess.
      // Only real topic words count here: filler, short words and everyday verbs ("so I looked up something") never pick a guide.
      const topic = wordsB.filter(w => (w.length >= 4 || SINGLE.has(w)) && !VERB.has(w) && !FILLER.has(w) && !GENERIC.has(w));
      const hits = GUIDES.filter(g => career || g.type !== 'Field Guide').map(g => ({ g, n: topic.filter(w => WORDS.get(g).has(w) && (DF.get(w) || 0) <= 3).length })).filter(x => x.n > 0).sort((a, b) => b.n - a.n);
      if (hits.length && (hits.length === 1 || hits[0].n > hits[1].n)) return { kind: 'guide', guide: hits[0].g, words, score: hits[0].n };
      if (hits.length > 1) return { kind: 'choose', options: hits.filter(x => x.n === hits[0].n).slice(0, 5).map(x => x.g), words };
      return { kind: 'none', words };
    }
    // Only one generic word matched and the student's topic word matched nothing (e.g. "learn python"): don't guess.
    const shared = scored[0].g.converted ? scored.length > 1 : scored.filter(x => !x.g.converted).length > 1; // the one matched word is used by several guides
    if (scored[0].score === 1 && shared && words.some(w => !VOCAB.includes(w))) return { kind: 'none', words };
    let top = scored.filter(x => x.score === scored[0].score);
    if (top.length > 1 && top.filter(x => !x.g.converted).length === 1) top = top.slice(0, 1);
    // Vague: a tie, or a single weak word that several guides share.
    const weak = scored[0].score === 1 && shared;
    if (top.length > 1 || weak) return { kind: 'choose', options: (top.length > 1 ? top : scored).slice(0, 5).map(x => x.g), words };
    return { kind: 'guide', guide: scored[0].g, words, score: scored[0].score };
  }

  // ---- Recommendation. s = { budget, time, exp, tools: null|[keys], safety: 'no'|'yes'|'unsure' }, words = search words. ----
  const RANK = { fits: 0, check: 0, cond: 0, over: 4, blocked: 4, unsafe: 9 };
  function recommend(g, s, words) {
    const danger = !!g.safety && !!s.safety && s.safety !== 'no';
    if (danger && !(g.safety.keep || []).length) return { stop: s.safety, best: null, others: [], unsafe: [], noMatch: false };
    const have = s.tools ? new Set(s.tools) : null;
    const list = g.routes.map(r => {
      let cost = r.cost ? r.cost.slice() : null, blocked = false, owned = false;
      const notes = [], needs = [], unknown = [];
      for (const t of r.tools) {
        const it = g.items[t] || TOOLS[t];
        if (it.access) { unknown.push(it.need); continue; } // situation, not a tool: shown as a need, never ruled out by "None of these"
        // Tools not answered yet: a buyable item still counts in the cost, so a kit never shows as Free.
        if (!have) { if (it.buy) { if (cost) { cost[0] += it.buy[0]; cost[1] += it.buy[1]; } notes.push(['ok', 'Includes buying ' + it.buyNote + ' ($' + it.buy[0] + (it.buy[1] !== it.buy[0] ? '–' + it.buy[1] : '') + '), unless you already have one']); } else unknown.push(it.need); continue; }
        if (have.has(t)) { if (it.buy) owned = true; continue; }
        if (it.buy) { if (cost) { cost[0] += it.buy[0]; cost[1] += it.buy[1]; } notes.push(['ok', 'Includes buying ' + it.buyNote + ' ($' + it.buy[0] + (it.buy[1] !== it.buy[0] ? '–' + it.buy[1] : '') + ')']); }
        else { blocked = true; needs.push(it.need); }
      }
      const B = s.budget;
      let status;
      if (danger && !g.safety.keep.includes(r.key)) status = 'unsafe';
      else if (blocked) status = 'blocked';
      else if (B != null && B !== Infinity && cost && cost[0] > B) { status = 'over'; needs.push('$' + (cost[0] - B) + ' more in your budget'); }
      else {
        status = 'fits';
        if (B != null && B !== Infinity) {
          if (cost === null) { if (!g.converted) { status = 'cond'; notes.push(['warn', 'Cost unknown: get a quote before you commit']); } }
          else if (cost[1] > B && cost[0] === 0 && cost[1] - B <= 10) notes.push(['ok', 'Usually within your budget, but could cost up to $' + cost[1]]); // often free, at most a few dollars over: not worth a warning
          else if (cost[1] > B) { status = 'cond'; notes.push(['warn', 'Could cost up to $' + cost[1] + ', more than your budget']); }
          else notes.push(['ok', 'Within your budget']);
        }
        if (unknown.length) { if (status === 'fits') status = 'check'; notes.push(['warn', 'You’ll need ' + unknown.join(' and ')]); }
      }
      let score = r.priority;
      if (words && r.terms && r.terms.some(t => phraseIn(words, t))) score -= 3.5; // the student's own words point at this route
      // Do it vs Learn it: a route made for the other goal drops down the list, with a note saying why.
      if (s.goal && r.goal && r.goal !== 'both' && r.goal !== s.goal) { score += 3; notes.push(['warn', s.goal === 'learn' ? 'Gets it done, but you won’t learn much of the skill this way' : 'Teaches the skill, but takes longer than just getting it done']); }
      else if (s.goal && r.goal === s.goal) { score -= 1.2; notes.push(['ok', s.goal === 'learn' ? 'Made for learning the skill' : 'The quickest way to get it done']); }
      if (s.time != null && s.time !== Infinity && r.time && r.time[0] > s.time) { score += 1.5; notes.push(['warn', 'Takes longer than the time you picked']); }
      if (s.exp != null && r.level > s.exp) { score += 1.5; notes.push(['warn', 'Needs more experience than you picked (you can learn it)']); }
      if (status === 'cond') score += 1;
      if (status === 'check') score += 0.5; // something still to confirm
      if (owned && (status === 'fits' || status === 'check')) { score -= 0.6; notes.push(['ok', 'Uses a tool you already have']); }
      return { r, status, cost, notes, needs, score, rank: RANK[status] };
    });
    list.sort((a, b) => a.rank - b.rank || a.score - b.score);
    const ok = list.filter(l => l.rank < 9), unsafe = list.filter(l => l.rank >= 9);
    const best = ok[0] || null;
    return { stop: danger ? s.safety : false, best, others: ok.slice(1), unsafe, noMatch: !!best && best.rank >= 4 };
  }

  // ---- "What changes if you adjust": try each other control value and each missing tool. ----
  const OPTS = { budget: [['Free', 0], ['Under $25', 25], ['Under $100', 100], ['Any budget', Infinity]], time: [['Under 1 hr', 60], ['A day', DAY], ['Longer', Infinity]], exp: [['No skill', 0], ['Some skill', 1], ['Experienced', 2]], goal: [['If you want to learn the skill', 'learn'], ['If you just want it done', 'do']] };
  function adjustments(g, s, words) {
    const base = recommend(g, s, words); if (!base.best) return [];
    const out = [], seen = new Set([base.best.r.key + base.best.status]);
    const add = (label, alt) => { const b = alt.best; if (!b || b.rank >= 4 || b.r.key === base.best.r.key) return; const k = b.r.key + b.status; if (seen.has(k)) return; seen.add(k); out.push({ label, route: b.r, status: b.status }); };
    for (const [k, opts] of Object.entries(OPTS)) { if (k === 'goal' && !g.routes.some(r => r.goal)) continue; for (const [lab, v] of opts) if (v !== s[k]) add(lab, recommend(g, Object.assign({}, s, { [k]: v }), words)); }
    const allTools = [...new Set(g.routes.flatMap(r => r.tools))];
    for (const t of allTools) if (!s.tools || !s.tools.includes(t)) add('If you had ' + (g.items[t] || TOOLS[t]).need, recommend(g, Object.assign({}, s, { tools: (s.tools || []).concat(t) }), words));
    return out.slice(0, 3);
  }

  // ---- Tests ----
  const I = Infinity;
  const SEARCH_TESTS = [ // real student searches from the Dec 2026 feedback form, plus vague ones
    ['What do I do when my cars check engine light comes on', 'G-0044'], ['check engine light', 'G-0044'], ['How to create my own mobile app', 'P-0020'], ['app', 'P-0020'],
    ['How can i make money from home', 'G-0046'], ['How can i build a computer', 'P-0007'], ['how to build a computer app', 'G-0003'], ['how to fix a computer', 'G-0054'],
    ['How to get a job', 'G-0011'], ['how do i determine when my brakes need to be replace in my car', 'G-0045'], ['investing in stock', 'G-0027'],
    ['good ways to get money for college', 'G-0052'], ['jump start', 'G-0043'], ['How can i change a tire', 'G-0066'], ['How can i start becoming an electrician', 'F-0052'],
    ['How to make a garden', 'G-0026'], ['Money', 'choose'], ['car', 'choose'], ['learning', 'choose'], ['lern to make an app', 'P-0020'], ['chek engine lite', 'G-0044'], ['how to lern pyhton', 'G-0003'], ['how do i make a resume', 'new-resume'], ['how to use ai to study', 'G-0006'], ['how to 3d print something', 'P-0018'], ['how to add ram to my laptop', 'G-0054'], ['replace laptop hard drive', 'G-0054'], ['how to start a business', 'G-0020'], ['how to make a desktop app', 'G-0003'], ['how to start my own buisness', 'G-0020'], ['learn python', 'G-0003'], ['how do i set up my resume professionally', 'new-resume'], ['how to weld', 'G-0049'], ['tire pressure light', 'G-0069'], ['how to grow tomatoes', 'G-0026'], ['my toilet keeps running', 'G-0057'], ['make a video game', 'G-0051'], ['tire pressure light is on', 'G-0069'], ['my car is making a weird noise', 'G-0017'], ['how to build a robot', 'G-0004'], ['how to practice for a job interview', 'G-0002'], ['how to learn welding', 'G-0049'], ['how do i make a game', 'G-0051'], ['How do detectives solve impossible crimes', 'none'], ['i want to sell clothes or hats or somthing so i looked up how to get a manufacturer', 'none'], ['how to read people to see if they really want to help you', 'none'], ['how to find a manufacturer for clothes', 'none'], ['summer job', 'G-0011'], ['first aid', 'none'], ['add up a column of numbers in excel', 'none'], ['building a generator', 'new-generator'], ['replace a light switch', 'G-0058'], ['fix cracked phone screen', 'new-phone'], ['how to build a solar oven', 'new-solar-oven'], ['How to make a birdhouse', 'new-birdhouse'], ['my outlet is not working', 'G-0058'], ['how to fix my broken iphone screen', 'new-phone'], ['build a website', 'new-website'], ['how do i make my own website', 'new-website'], ['register a domain name', 'G-0021']
  ];
  const TESTS = [
    { g: 'new-website', name: 'Do it: Google Sites first', s: { goal: 'do' }, expect: { best: 'sites' } },
    { g: 'new-website', name: 'Learn it: freeCodeCamp first, Google Sites last', s: { goal: 'learn' }, expect: { best: 'learn' } },
    { g: 'new-website', name: 'No goal picked: Google Sites first, as before', s: {}, expect: { best: 'sites' } },
    { g: 'G-0004', name: '"how to build a robot", no answers: free simulator first, not the $110 kit', q: 'how to build a robot', s: {}, expect: { best: 'sim' } },
    { g: 'G-0004', name: 'Do it, owns a kit: build with the kit', s: { goal: 'do', tools: ['kit', 'computer'] }, expect: { best: 'kit' } },
    { g: 'G-0044', name: 'No answers: best overall', s: {}, expect: { best: 'store', status: 'check' } },
    { g: 'G-0044', name: '$0, taps None of these: free scan still offered', s: { budget: 0, tools: [] }, expect: { best: 'store', status: 'check' } },
    { g: 'G-0044', name: '$0, owns a reader', s: { budget: 0, tools: ['obd'] }, expect: { best: 'reader', status: 'fits' } },
    { g: 'G-0044', name: 'Search "read the code myself", $25, no reader', q: 'read check engine code', s: { budget: 25, tools: [] }, expect: { route: 'reader', status: 'cond' } },
    { g: 'G-0044', name: 'Search "diagnose my check engine light", $200', q: 'diagnose my check engine light', s: { budget: 200 }, expect: { best: 'shop', status: 'fits' } },
    { g: 'G-0044', name: 'Budget boundary $182 for diagnosis', q: 'diagnose check engine light', s: { budget: 182 }, expect: { best: 'shop', status: 'cond' } },
    { g: 'G-0044', name: 'Flashing light: stop, then tow to a shop', s: { safety: 'yes' }, expect: { best: 'shop', unsafe: 'store' } },
    { g: 'G-0044', name: 'Not sure if flashing', s: { safety: 'unsure' }, expect: { best: 'shop', unsafe: 'store' } },
    { g: 'G-0045', name: 'Brakes, not sure: inspection still shown', s: { safety: 'unsure' }, expect: { best: 'free' } },
    { g: 'G-0044', name: 'Diagnosis wanted, $0: no dead end', q: 'diagnose check engine light', s: { budget: 0, tools: [] }, expect: { best: 'store' } },
    { g: 'G-0066', name: 'Unsafe roadside: only roadside help shown', s: { safety: 'yes' }, expect: { best: 'roadside', unsafe: 'spare' } },
    { g: 'G-0066', name: 'Has spare, free', s: { budget: 0, tools: ['spare'] }, expect: { best: 'spare', status: 'fits' } },
    { g: 'G-0043', name: 'Owns cables, free', s: { budget: 0, tools: ['cables'] }, expect: { best: 'cables', status: 'check' } },
    { g: 'G-0043', name: 'Owns a jump pack', s: { budget: 0, tools: ['pack'] }, expect: { best: 'pack', status: 'fits' } },
    { g: 'G-0043', name: 'Swollen battery: no jump', s: { safety: 'yes' }, expect: { best: 'roadside', unsafe: 'cables' } },
    { g: 'G-0054', name: 'Unknown repair cost, $25', s: { budget: 25 }, expect: { route: 'check', status: 'cond' } },
    { g: 'G-0054', name: 'Search mentions SSD upgrade', q: 'upgrade laptop ssd', s: { tools: ['hand'] }, expect: { best: 'upgrade' } },
    { g: 'P-0007', name: 'Under $100: no dead end', s: { budget: 100, tools: ['hand', 'computer'] }, expect: { noMatch: false, best: 'build', status: 'cond' } },
    { g: 'P-0007', name: 'Any budget, no tools: prebuilt', s: { budget: I, tools: [] }, expect: { best: 'prebuilt', status: 'fits' } },
    { g: 'P-0020', name: 'No computer: closest route needs one', s: { tools: [] }, expect: { noMatch: true } },
    { g: 'G-0046', name: 'Needs money within a day', s: { time: DAY, exp: 0 }, expect: { best: 'service' } },
    { g: 'G-0046', name: 'Scam message: warning, safe routes stay', s: { safety: 'yes' }, expect: { best: 'job' } },
    { g: 'G-0027', name: 'Guaranteed-returns pitch: practice only', s: { safety: 'yes' }, expect: { best: 'practice', unsafe: 'teen' } },
    { g: 'G-0011', name: 'Search says apprenticeship', q: 'apprenticeship', s: {}, expect: { best: 'appr' } },
    { g: 'G-0053', name: 'Free, no computer: no dead end', s: { budget: 0, tools: [] }, expect: { noMatch: true } },
    { g: 'G-0055', name: 'Hand tools, $25', s: { budget: 25, tools: ['hand'] }, expect: { best: 'warranty', status: 'check' } },
    { g: 'G-0055', name: 'No hand tools, $0: closest option', s: { budget: 0, tools: [] }, expect: { noMatch: true } },
    { g: 'G-0055', name: 'Shutoff fails: plumber only', s: { safety: 'yes' }, expect: { best: 'pro', unsafe: 'diy' } },
    { g: 'G-0026', name: 'Under $25: container fits with condition', s: { budget: 25 }, expect: { best: 'pot', status: 'cond' } },
    { g: 'new-website', name: 'Website, no answers: Google Sites first', s: {}, expect: { best: 'sites' } },
    { g: 'new-website', name: 'Website, wants AI help', q: 'build a website with ai', s: {}, expect: { best: 'ai' } },
    { g: 'new-resume', name: 'Resume, no answers: template first', s: {}, expect: { best: 'template' } },
    { g: 'new-resume', name: 'Resume, wants it checked', q: 'review my resume', s: {}, expect: { best: 'review' } },
    { g: 'G-0006', name: 'AI study, test coming: NotebookLM quiz', q: 'study for test with ai', s: { budget: 0, tools: ['computer'] }, expect: { best: 'notebook', status: 'fits' } },
    { g: 'G-0006', name: 'No computer: recall practice still fits', s: { tools: [] }, expect: { best: 'recall', status: 'fits' } },
    { g: 'P-0018', name: '3D print, no answers: ready-made model', s: {}, expect: { best: 'download' } },
    { g: 'P-0018', name: 'Load-bearing part: design fit test only', s: { safety: 'yes' }, expect: { best: 'design', unsafe: 'download' } },
    { g: 'P-0018', name: 'Can use a school printer (simulator S31): print a model, never buy', s: { budget: 0, tools: ['computer', 'printer'] }, expect: { best: 'download', status: 'fits' } },
    { g: 'P-0018', name: 'Wants own printer, $100: over budget', q: 'buy 3d printer', s: { budget: 100, tools: ['computer'] }, expect: { route: 'own', status: 'over' } },
    { g: 'G-0054', name: 'Search "add ram": RAM route first', q: 'add ram laptop', s: { tools: ['hand'] }, expect: { best: 'ram' } },
    { g: 'G-0054', name: 'Add RAM, $100: free fixes, RAM over budget', q: 'add ram laptop', s: { budget: 100, tools: ['hand'] }, expect: { route: 'ram', status: 'over' } },
    { g: 'G-0020', name: 'Business, $0: test the idea (sample may cost up to $25)', s: { budget: 0 }, expect: { best: 'test', status: 'cond' } },
    { g: 'G-0020', name: 'Search "register an LLC", $100', q: 'register llc', s: { budget: 100, tools: ['computer'] }, expect: { best: 'register', status: 'fits' } },
    { g: 'G-0003', name: 'Search "desktop app": automate route', q: 'make a desktop app', s: { tools: ['computer'] }, expect: { best: 'automate' } },
    { g: 'G-0003', name: 'No answers: CS50P first step', s: {}, expect: { best: 'cs50p' } },
    { g: 'G-0058', name: 'Light switch, no answers: simple checks first', s: {}, expect: { best: 'simple' } },
    { g: 'G-0058', name: 'Switch sparks: electrician only', s: { safety: 'yes' }, expect: { best: 'pro', unsafe: 'simple' } },
    { g: 'new-phone', name: 'Cracked screen, $0: protect and back up', s: { budget: 0 }, expect: { best: 'protect' } },
    { g: 'new-phone', name: 'Cracked screen, any budget, wants it fixed', q: 'repair phone screen at shop', s: { budget: I }, expect: { best: 'shop', status: 'fits' } },
    { g: 'new-phone', name: 'DIY with $100, no kit: kit cost added', q: 'replace screen myself diy', s: { budget: 100, tools: [] }, expect: { route: 'diy', status: 'cond' } },
    { g: 'new-phone', name: 'Battery bulging: shop only', s: { safety: 'yes' }, expect: { best: 'shop', unsafe: 'diy' } },
    { g: 'new-generator', name: 'Wants to power a house: LED project only', s: { safety: 'yes' }, expect: { best: 'coil' } },
    { g: 'new-generator', name: '$0: simulator first', s: { budget: 0, tools: ['computer'] }, expect: { best: 'sim', status: 'fits' } },
    { g: 'new-solar-oven', name: 'Solar oven, under $25', s: { budget: 25 }, expect: { best: 'pizza', status: 'fits' } },
    { g: 'new-birdhouse', name: 'Unsupervised power tools: kit only', s: { safety: 'yes' }, expect: { best: 'kit', unsafe: 'plans' } },
    { g: 'G-0069', name: 'Tire pressure, no gauge, free: tire shop check', s: { budget: 0, tools: [] }, expect: { best: 'shop', status: 'fits' } },
    { g: 'G-0069', name: 'Owns a gauge: check it yourself', q: 'check tire pressure myself', s: { tools: ['gauge'] }, expect: { best: 'diy' } },
    { g: 'G-0017', name: 'Car symptom, no answers: write it down first', s: {}, expect: { best: 'manual' } },
    { g: 'G-0017', name: 'Grinding or overheating: shop only', s: { safety: 'yes' }, expect: { best: 'shop', unsafe: 'diy' } },
    { g: 'G-0004', name: 'Robot, $0: simulator', s: { budget: 0, tools: ['computer'] }, expect: { best: 'sim', status: 'fits' } },
    { g: 'G-0004', name: 'Robot, $100, no kit: kit over budget', q: 'buy robot kit', s: { budget: 100, tools: ['computer'] }, expect: { route: 'kit', status: 'over' } },
    { g: 'G-0051', name: 'Game, never coded: Scratch', s: { exp: 0, tools: ['computer'] }, expect: { best: 'scratch' } },
    { g: 'G-0049', name: 'Welding unsupervised: supervised class first', s: { safety: 'yes' }, expect: { best: 'class' } },
    { g: 'G-0049', name: 'Welding, $0: school class', s: { budget: 0 }, expect: { best: 'class', status: 'fits' } },
    { g: 'G-0002', name: 'Interview, no computer: practice with a person', s: { tools: [] }, expect: { best: 'person', status: 'fits' } },
    { g: 'G-0002', name: 'Computer but not OK to use AI: AI mock interview ruled out', s: { tools: ['computer'] }, expect: { route: 'ai', status: 'blocked' } },
    { g: 'G-0002', name: 'Computer and OK to use AI: AI mock interview', s: { tools: ['computer', 'aiok'] }, expect: { best: 'ai', status: 'fits' } },
    { g: 'new-website', name: 'Not OK to use AI: AI route ruled out, Google Sites still fits', s: { tools: ['computer'] }, expect: { route: 'ai', status: 'blocked' } }
  ];
  function runSearchTest([q, want]) {
    const r = search(q);
    const got = r.kind === 'guide' ? r.guide.id : r.kind === 'choose' ? 'choose (' + r.options.map(g => g.id).join(', ') + ')' : r.kind;
    return { got, pass: r.kind === 'guide' ? r.guide.id === want : r.kind === want };
  }
  function runTest(t) {
    const g = GUIDES.find(x => x.id === t.g), words = t.q ? norm(t.q) : null, res = recommend(g, t.s, words), e = t.expect;
    let got, pass;
    if (e.stop) { got = res.stop && !res.best ? 'Safety stop' : 'No stop'; pass = !!res.stop && !res.best; }
    else if (e.noMatch) { got = res.noMatch ? 'Closest: ' + res.best.r.key + ', needs ' + res.best.needs.join(', ') : 'Matched ' + (res.best && res.best.r.key); pass = res.noMatch; }
    else if (e.route) { const x = [res.best, ...res.others].find(l => l.r.key === e.route); got = e.route + ': ' + x.status; pass = x.status === e.status; }
    else {
      const b = res.best, un = e.unsafe ? res.unsafe.some(l => l.r.key === e.unsafe) : true;
      got = b ? b.r.key + ' (' + b.status + ')' + (e.unsafe ? (un ? '; ' + e.unsafe + ' hidden' : '; ' + e.unsafe + ' shown') : '') : 'none';
      pass = !!b && b.r.key === e.best && (!e.status || b.status === e.status) && un && (e.noMatch !== false || !res.noMatch);
    }
    return { got, pass };
  }

  return { search, norm, recommend, adjustments, OPTS, TESTS, SEARCH_TESTS, runTest, runSearchTest };
  }
  const D0 = root.KHDATA || (typeof require !== 'undefined' ? require('./finder-guides.js') : null);
  const API = create(D0); API.create = create;
  root.KH = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
