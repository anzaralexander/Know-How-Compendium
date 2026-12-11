// Shortcut finder for the live site (PROPOSED, preview only).
// A search tries the finder first:
//   - a guide with full routes      -> the shortcut page  #/s/<id>/<search>
//   - an r17 entry with no routes   -> its existing entry page  #/e/<id>
//   - "which do you mean"           -> a choice page  #/sc/<search>
//   - closest match or no match     -> the site's existing search results (unchanged)
// Turn it off with `finder: false` in js/config.js.
(function (root) {
  const D = root.KHDATA;
  let K = null;
  const KEY = 'khs-shortcuts-v3';
  const COLORS = ['var(--kf-red)', 'var(--kf-blue)', 'var(--kf-amber)'];
  const CTL = {
    goal: { label: 'Your goal', opts: [['Do it now', 'do', 'do'], ['Learn the skill', 'learn', 'learn']] },
    budget: { label: 'Budget', opts: [['Free', 'free', 0], ['Under $25', '25', 25], ['Under $100', '100', 100], ['Any', 'any', Infinity]] },
    time: { label: 'Time', opts: [['Under 1 hr', 'hour', 60], ['A day', 'day', 480], ['Longer', 'longer', Infinity]] },
    skill: { label: 'Experience', opts: [['Never done this', 'none', 0], ['Done it before', 'some', 1], ['Confident doing it', 'experienced', 2]] }
  };
  const LEVEL = ['No experience needed', 'Some experience', 'Experienced'];
  const STATUS = { fits: 'Fits your situation', check: 'Fits if you have what it needs', cond: 'May exceed your budget: confirm cost first', over: 'Over your budget', blocked: 'Needs something you don’t have', unsafe: 'Not safe right now' };
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const enc = encodeURIComponent;

  let st = { c: { budget: null, time: null, skill: null, goal: null }, tools: null, safety: {}, done: {} };
  try { const sv = JSON.parse(localStorage.getItem(KEY)); if (sv && sv.c) { st = Object.assign(st, sv); for (const k in st.c) if (st.c[k] === 'Inf') st.c[k] = Infinity; } } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st, (k, v) => v === Infinity ? 'Inf' : v)); } catch (e) {} };

  // ---- Data: hand-made guides keep their routes; every other r17 guide becomes a search-only stub that opens its entry page. ----
  const STOPW = new Set('a an the my i to how do does can what when where is are you your me of on in it its for and or with want need should would will be get getting first own basic safely without'.split(' '));
  const split = s => String(s || '').split(';').map(x => x.trim()).filter(x => x.length > 2);
  function init(entries) {
    const have = new Set(D.GUIDES.map(g => g.id));
    const byId = new Map(entries.map(e => [e.id, e]));
    D.GUIDES.forEach(g => { const e = byId.get(g.id); if (e) g.terms = [...new Set(g.terms.concat(split(e.aliases).map(a => a.toLowerCase())))]; });
    for (const e of entries) {
      if (!['Quick Guide', 'Learning Path', 'Field Guide'].includes(e.type) || have.has(e.id)) continue;
      const tw = e.title.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter(w => w && !STOPW.has(w));
      const terms = split(e.aliases).map(a => a.toLowerCase()).concat(e.title.toLowerCase(), tw.slice(1).map((w, i) => tw[i] + ' ' + w));
      D.GUIDES.push({ id: e.id, type: e.type, title: e.title, summary: e.summary || '', converted: true, terms: [...new Set(terms)], items: {}, routes: [] });
    }
    K = root.KH.create(D);
    buildLinks(entries);
  }

  // Where a search should go, or null to show the site's normal results.
  function target(q) {
    if (!K) return null;
    const r = K.search(q);
    if (r.budget != null) { st.c.budget = r.budget; save(); }
    if (r.kind === 'guide') {
      if (!r.guide.converted) return '#/s/' + enc(r.guide.id) + '/' + enc(q);
      return r.closest ? null : '#/e/' + enc(r.guide.id);
    }
    if (r.kind === 'choose') return '#/sc/' + enc(q);
    return null;
  }
  const hrefFor = (g, q) => g.converted ? '#/e/' + enc(g.id) : '#/s/' + enc(g.id) + '/' + enc(q);

  // ---- Links: any tool, site or resource named in a step becomes a link. ----
  // Names come from the guides' own LINKS list and from r17 Resource entries (title -> URL).
  let LINKS = [];
  const reEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function buildLinks(entries) {
    const m = new Map(Object.entries(D.LINKS || {}));
    for (const e of entries || []) if (e.type === 'Resource' && e.url && /^https:\/\//.test(e.url) && e.title.length >= 5 && !/[—:(]/.test(e.title) && !m.has(e.title)) m.set(e.title, e.url);
    LINKS = [...m].sort((a, b) => b[0].length - a[0].length).map(([name, url]) => [name, url, new RegExp('(^|[^A-Za-z0-9])(' + reEsc(name) + ')(?![A-Za-z0-9])')]);
  }
  function linkify(text) {
    const parts = [];
    let t = text;
    for (const [name, url, re] of LINKS) {
      t = t.replace(re, (all, pre, hit) => { parts.push(`<a href="${esc(url)}" target="_blank" rel="noopener">${hit}</a>`); return pre + '\u0000' + (parts.length - 1) + '\u0000'; });
    }
    return t.replace(/\u0000(\d+)\u0000/g, (x, i) => parts[+i]);
  }

  // ---- Views ----
  const money = c => !c ? 'Unknown' : c[1] === 0 ? 'Free' : c[0] === c[1] ? '$' + c[0] : '$' + c[0] + '–' + c[1];
  function dur(m) { if (m < 60) return m + ' min'; if (m < 1440) { const h = m / 60; return (h % 1 ? h.toFixed(1) : h) + ' hr'; } if (m < 10080) return Math.round(m / 480) + ' days'; if (m < 43200) return Math.round(m / 10080) + ' wk'; if (m < 525600) return Math.round(m / 43200) + ' mo'; return Math.round(m / 525600) + ' yr'; }
  const span = t => !t ? 'Varies' : t[1] == null ? dur(t[0]) + '+' : t[0] === t[1] ? dur(t[0]) : dur(t[0]) + '–' + dur(t[1]);
  // Working time and calendar time are different things: "4 hr of work, over 1 day–2 wk".
  const hrs = m => m < 60 ? m + ' min' : m < 600 && m % 60 ? (m / 60).toFixed(1) + ' hr' : Math.round(m / 60) + ' hr';
  const cal = m => m < 480 ? dur(m) : m < 10080 ? (Math.round(m / 480) === 1 ? '1 day' : Math.round(m / 480) + ' days') : dur(m);
  const range = (t, f) => t[1] == null ? f(t[0]) + '+' : f(t[0]) === f(t[1]) ? f(t[0]) : f(t[0]).replace(/ (min|hr|days?|wk|mo|yr)$/, (x, u) => f(t[1]).endsWith(u) || (u === 'day' && /days$/.test(f(t[1]))) ? '' : x) + '–' + f(t[1]);
  const timeFact = r => r.active ? `${range(r.active, hrs)} of work, over ${range(r.time, cal)}` : r.time ? range(r.time, dur) : 'Varies';
  const toolsOf = (g, r) => r.tools.map(k => (g.items[k] || D.TOOLS[k]).need);
  const srcList = (list, label) => list && list.length ? `<p class="src">${label || 'Sources'}: ${list.map(([l, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}</a>`).join(' · ')}</p>` : '';
  const sit = g => ({ budget: st.c.budget, time: st.c.time, exp: st.c.skill, goal: hasGoals(g) ? st.c.goal : null, tools: st.tools, safety: st.safety[g.id] || 'no' });
  const hasGoals = g => g.routes.some(r => r.goal && r.goal !== 'both') && g.routes.some(r => r.goal === 'learn');
  const isMulti = r => r.time && (r.time[1] == null || r.time[1] >= DAY_MIN);
  const DAY_MIN = 480;
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);

  // A copy-ready block: a template, a script for what to say, or an AI prompt.
  // Folded to one row so the page stays short; Copy works without opening it.
  const copyBox = (label, text, cls, open, extra) => `<details class="copy ${cls || ''}"${open ? ' open' : ''}><summary class="copy-h"><b>${esc(label)}</b><span class="copy-act"><span class="peek">Show</span><button type="button" class="copy-btn">Copy</button></span></summary><pre>${esc(text)}</pre>${extra ? `<div class="copy-x">${extra}</div>` : ''}</details>`;
  const fillPrompt = t => t
    .replace('{budget}', st.c.budget == null ? 'not set' : st.c.budget === 0 ? 'free only' : st.c.budget === Infinity ? 'flexible' : '$' + st.c.budget + ' or less')
    .replace('{time}', st.c.time == null ? 'not set' : st.c.time <= 60 ? 'under 1 hour at a time' : st.c.time <= DAY_MIN ? 'about a day' : 'more than a day is fine')
    .replace('{goal}', st.c.goal === 'learn' ? 'learn the skill' : st.c.goal === 'do' ? 'get it done' : 'not set')
    .replace('{skill}', st.c.skill == null ? 'not set' : ['never done this', 'done it before', 'confident'][st.c.skill]);

  // Words a beginner may not know get a tap-to-see meaning the first time they appear (never inside a link).
  function gloss(html, g, used) {
    if (!g.glossary) return html;
    return html.split(/(<a [^>]*>.*?<\/a>)/).map((part, i) => {
      if (i % 2) return part;
      for (const [term, def] of Object.entries(g.glossary)) {
        if (used.has(term)) continue;
        const re = new RegExp('(^|[^A-Za-z0-9-])(' + reEsc(term) + ')(?![A-Za-z0-9-])', term === term.toUpperCase() ? '' : 'i');
        if (!re.test(part)) continue;
        used.add(term);
        part = part.replace(re, (all, pre, hit) => `${pre}<button type="button" class="term" aria-expanded="false">${hit}</button><span class="def" hidden> (${esc(def)})</span>`);
      }
      return part;
    }).join('');
  }

  // The situation, folded into one line. It opens when tapped and stays open while answering.
  let fitOpen = false;
  function fitPanel(g) {
    const ctl = Object.entries(CTL).filter(([k]) => k !== 'goal' || hasGoals(g));
    const picked = ctl.map(([k, c]) => { const o = c.opts.find(o => o[2] === st.c[k]); return o ? o[0] : k === 'budget' && st.c.budget != null ? '$' + st.c.budget : null; }).filter(Boolean);
    if (st.tools) picked.push(st.tools.length ? 'Tools: ' + st.tools.length : 'No tools');
    const sum = picked.length ? `Fitted to you: <b>${esc(picked.join(' · '))}</b> <span class="kf-edit">Change</span>` : `Fit this to your ${hasGoals(g) ? 'goal, ' : ''}budget, time and experience <span class="kf-edit">Choose</span>`;
    let h = '';
    for (const [k, c] of ctl) h += `<fieldset class="q"><legend>${c.label}</legend><div class="chips">${c.opts.map(([lab, val, n]) => `<button type="button" class="chip" data-control="${k}" data-value="${val}" aria-pressed="${st.c[k] === n}">${lab}</button>`).join('')}${k === 'budget' && st.c.budget != null && !c.opts.some(o => o[2] === st.c.budget) ? `<button type="button" class="chip" data-control="budget" data-value="typed" aria-pressed="true">$${st.c.budget} (from your search)</button>` : ''}</div></fieldset>`;
    const tools = Object.entries(D.TOOLS).concat(Object.entries(g.items).filter(([k, t]) => !t.access));
    h += `<fieldset class="q"><legend>Tools on hand</legend><div class="chips">${tools.map(([k, t]) => `<button type="button" class="chip" data-control="tools" data-value="${k}" aria-pressed="${!!(st.tools && st.tools.includes(k))}">${esc(t.label)}</button>`).join('')}<button type="button" class="chip" data-control="tools" data-value="none" aria-pressed="${!!(st.tools && !st.tools.length)}">None of these</button></div></fieldset>`;
    return `<details class="kf-fit"${fitOpen ? ' open' : ''}><summary>${sum}</summary><div class="fit-body">${h}<p class="hint">Optional. Your answers stay on this device. ${picked.length ? '<button type="button" class="linkish" data-reset="1">Clear my answers</button>' : ''}</p></div></details>`;
  }

  // Every route is a dropdown. The best one is open at the top; the rest follow in rank order, closed.
  function routeCard(g, l, best, res, rank, used) {
    const r = l.r, c = COLORS[g.routes.indexOf(r)] || 'var(--kf-mute)';
    const pillText = pillFor(g, l);
    const label = best ? (res.noMatch ? 'Closest option (not a match yet)' : res.partial ? 'Closest match' : 'Your shortcut') : 'Option ' + rank;
    const key = g.id + ':' + r.key, done = new Set((st.done || {})[key] || []);
    const multi = best && isMulti(r);
    const steps = r.steps.map((x, i) => { const t = gloss(linkify(x), g, used); return multi ? `<li><label><input type="checkbox" data-step="${i}"${done.has(i) ? ' checked' : ''}><span>${t}</span></label></li>` : `<li>${t}</li>`; }).join('');
    const p = r.prompt;
    const ai = p ? `<div class="ai"><p class="small"><b>Before you paste:</b> leave out your full name, address, school and passwords. Use [brackets] instead.</p>${copyBox(p.label || 'AI starter prompt', fillPrompt(p.text), 'prompt', false, `${p.next && p.next.length ? `<p class="small"><b>Then try:</b></p><ul class="small">${p.next.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}<p class="small muted">${esc(D.AI_CARE)}${p.ages ? ' ' + esc(p.ages) : ''}</p>`)}</div>` : '';
    const kit = r.kit && r.kit.length ? `<h4 class="mini">Ready to use</h4>${r.kit.map(([lab, text]) => copyBox(lab, text)).join('')}` : '';
    // What the student must have comes before the steps, and stands out when it is what blocks the route.
    const needNotes = l.notes.filter(([k, t]) => /^You’ll need /.test(t)).map(([k, t]) => t.replace(/^You’ll need /, ''));
    const notes = l.notes.filter(([k, t]) => !/^You’ll need /.test(t));
    // One "Before you start" list per route: what it needs, then the topic's own prerequisites (shown on the recommended route only).
    const before = [needNotes.length ? cap(needNotes.join(' and ')) + '.' : '', r.requires ? linkify(r.requires) : ''].filter(Boolean).concat(best && g.before ? g.before.map(b => gloss(linkify(b), g, used)) : []);
    const more = [`<p><b>You get:</b> ${r.gets}</p>`, r.costNote && `<p><b>Cost:</b> ${r.costNote}</p>`, r.timeNote && `<p><b>Time:</b> ${r.timeNote}</p>`, `<p><b>Risk:</b> ${r.risk}.${g.safety ? ' If the answer to the safety check becomes yes, stop and follow the safety steps.' : ''}</p>`, srcList(r.src)].filter(Boolean).join('');
    return `<details class="${best ? 'best' : 'rt'}" style="--c:${c}"${best ? ` open data-sim="${res.noMatch || res.partial ? 'closest' : 'shortcut'}"` : ''}>
      <summary><span class="kick">${label} <span class="pill p-${l.status}">${esc(pillText)}</span>${r.done ? '' : ' <span class="pill">First step only</span>'}</span>
        <span class="${best ? 'h3' : 'h5'}">${r.title}</span>
        <span class="facts"><span>${money(l.cost)}</span> <span>${timeFact(r)}</span> <span>${LEVEL[r.level]}</span>${l.needs.length ? ` <span>Needs: ${l.needs.join('; ')}</span>` : ''}</span></summary>
      ${l.needs.length ? `<p class="req block"><b>You need this first:</b> ${esc(l.needs.join('; '))}.</p>` : ''}
      ${before.length ? `<div class="before"><h4>Before you start</h4><ul>${before.map(b => `<li>${b}</li>`).join('')}</ul>${best ? srcList(g.beforeSrc, 'Source') : ''}</div>` : ''}
      ${best && g.expert && g.expert.early ? expertBox(g) : ''}
      ${multi ? `<p class="progress" data-progress="${esc(key)}">${done.size} of ${r.steps.length} done · saved on this device</p>` : ''}
      <ol class="steps${multi ? ' check' : ''}" data-key="${esc(key)}">${steps}</ol>
      ${r.check ? `<p class="ok"><b>How you know it worked:</b> ${r.check}${r.done || !r.next ? '' : `<br><b>Still to do:</b> ${r.next}`}</p>` : ''}
      ${notes.length ? `<ul class="why">${notes.map(([k, t]) => `<li class="${k}">${t}</li>`).join('')}</ul>` : ''}
      ${ai}${kit}
      ${r.mistake ? `<p class="small"><b>Common mistake:</b> ${r.mistake}</p>` : ''}
      ${r.tradeoff ? `<p class="small"><b>Trade-off:</b> ${r.tradeoff}</p>` : ''}
      <details class="more"><summary>More: what you get, cost, time, risk and sources</summary>${more}</details></details>`;
  }

  // Specific labels instead of a generic status: "Needs a computer", "Over your budget".
  function pillFor(g, l) {
    const lacks = l.r.tools.filter(k => !(st.tools || []).includes(k)).map(k => (g.items[k] || D.TOOLS[k]).label.replace(/ \(.*\)$/, ''));
    const low = t => t.charAt(0).toLowerCase() + t.slice(1);
    return { fits: 'Fits your answers', check: lacks.length ? 'Needs ' + lacks.map(low).join(' and ') : 'Fits your answers', cond: 'May cost more than your budget', over: 'Over your budget', blocked: 'Needs ' + (l.needs[0] || 'something you don’t have'), unsafe: 'Not safe right now' }[l.status];
  }
  const expertBox = g => `<section class="expert"><h4>Expert’s shortcut</h4><p>${g.expert.tip}</p>${g.expert.skip ? `<p><b>Don’t waste money on</b> ${g.expert.skip}</p>` : ''}${srcList(g.expert.src, 'Source')}</section>`;
  function shortcut(view, id, q, missedLink) {
    const g = D.GUIDES.find(x => x.id === id);
    if (!g || g.converted) { location.replace('#/e/' + enc(id)); return; }
    const found = K.search(q), mine = found.kind === 'guide' && found.guide === g;
    const s = sit(g), res = K.recommend(g, s, mine ? found.words : null);
    res.partial = mine && !!found.closest;
    const used = new Set();
    let h = `<header class="ghead"><p class="idline">${g.proposedNew ? 'New guide, proposed' : esc(g.id)} · ${g.type}${g.proposedNew ? '' : ` · <a href="#/e/${enc(g.id)}">Full entry</a>`}</p><h2>${g.title}</h2><p class="sum">${g.summary}</p>
      ${g.example ? `<p class="example"><a href="${esc(g.example[1])}" target="_blank" rel="noopener">${esc(g.example[0])} →</a> <span>${esc(g.example[2] || '')}</span></p>` : ''}</header>`;
    if (res.partial) h += `<div class="alert near"><b>Closest guide we have.</b> It doesn’t cover “${esc(found.missing.join(' '))}”, so check that it fits your problem. ${missedLink(q)}</div>`;
    if (g.safety) h += `<div class="safe" data-sim="safety"><p>Safety check: ${g.safety.q}</p><div class="chips">${[['No', 'no'], ['Yes', 'yes'], ['Not sure', 'unsure']].map(([l, v]) => `<button type="button" class="chip" data-safety="${v}" aria-pressed="${(st.safety[g.id] || null) === v}">${l}</button>`).join('')}</div></div>`;
    if (res.stop) h += `<div class="alert stop"><h3>${res.stop === 'unsure' ? 'Not sure? Treat it as a yes' : 'Stop here first'}</h3><p><b>${g.safety.stop}</b></p><p>${g.safety.why}</p>${res.best ? `<p class="small">Only the safe options are shown below.${g.safety.keepNote ? ' ' + g.safety.keepNote : ''}</p>` : ''}</div>`;
    if (res.best) {
      if (res.noMatch) h += `<div class="alert near"><b>Nothing fits everything you picked yet.</b> To make it work you would need: ${res.best.needs.join('; ')}. The closest option is below.</div>`;
      h += routeCard(g, res.best, true, res, 1, used);
      if (g.expert && !g.expert.early) h += expertBox(g);
      if (g.stuck) h += `<details class="fold"><summary>If you’re stuck</summary><dl class="stuck">${g.stuck.map(([a, b]) => `<dt>${a}</dt><dd>${gloss(linkify(b), g, used)}</dd>`).join('')}</dl>${srcList(g.stuckSrc)}</details>`;
      if (g.handoff) h += `<details class="fold"><summary>Ask ${g.handoff.to} for help</summary><p class="small">Copy this, fill in the brackets, then send it or show it. It saves both of you time.</p>${copyBox('Your summary', g.handoff.text, '', true)}</details>`;
      // Only worth showing once the student has answered something, or when nothing fits yet.
      const answered = Object.values(st.c).some(v => v != null) || !!st.tools || res.noMatch;
      let adj = res.stop || !answered ? [] : K.adjustments(g, s, found.words).map(a => `<li><b>${a.label}:</b> ${a.route.title}</li>`);
      if (!adj.length && answered) adj = res.others.filter(l => l.needs.length).map(l => `<li><b>With ${l.needs.join(' and ')}:</b> ${l.r.title}</li>`).slice(0, 3);
      adj = adj.slice(0, 2);
      if (adj.length) h += `<div class="adj"><h4>What changes if you adjust</h4><ul>${adj.join('')}</ul></div>`;
      if (res.others.length) h += '<div class="others"><h4 class="sec">Other routes, best first</h4>' + res.others.map((l, i) => routeCard(g, l, false, res, i + 2, used)).join('') + '</div>';
    }
    // The fit bar sits right under the search bar and its feedback line, before anything else.
    view.innerHTML = `<div class="kf kf-page">${fitPanel(g)}<p class="crumbs"><a href="#/all/${enc(q)}">← All results for “${esc(q)}”</a></p>${h}</div>`;
    bind(view, () => shortcut(view, id, q, missedLink));
  }
  function choose(view, q, missedLink) {
    const r = K.search(q);
    if (r.kind !== 'choose') { location.replace('#/all/' + enc(q)); return; }
    view.innerHTML = `<div class="kf"><div class="msg"><h3>Which do you mean?</h3>${r.options.map(o => `<a class="choice" data-sim="choice" href="${hrefFor(o, q)}">${esc(o.title)}<small>${esc(o.summary)}</small></a>`).join('')}<p class="note"><a href="#/all/${enc(q)}">See all results instead</a> · ${missedLink(q)}</p></div></div>`;
  }
  function bind(view, rerender) {
    const box = view.querySelector('.kf');
    const fit = box.querySelector('.kf-fit'); if (fit) fit.addEventListener('toggle', () => { fitOpen = fit.open; });
    // Step checklists: progress is saved on this device.
    box.addEventListener('change', e => {
      const cb = e.target.closest('input[data-step]'); if (!cb) return;
      const ol = cb.closest('ol[data-key]'), key = ol.dataset.key;
      const on = [...ol.querySelectorAll('input[data-step]')].filter(x => x.checked).map(x => +x.dataset.step);
      st.done = st.done || {}; st.done[key] = on; save();
      const pr = box.querySelector(`[data-progress="${key}"]`); if (pr) pr.textContent = `${on.length} of ${ol.children.length} done · saved on this device`;
    });
    box.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.classList.contains('term')) { const d = t.nextElementSibling, open = t.getAttribute('aria-expanded') === 'true'; t.setAttribute('aria-expanded', String(!open)); d.hidden = open; return; }
      if (t.classList.contains('copy-btn')) { e.preventDefault(); const text = t.closest('.copy').querySelector('pre').textContent; const ok = () => { t.textContent = 'Copied ✓'; setTimeout(() => { t.textContent = 'Copy'; }, 2000); }; if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, () => {}); return; }
      const page = location.hash.match(/^#\/s\/([^/]+)/), gid = page && decodeURIComponent(page[1]);
      if (t.dataset.reset) { st.c = { budget: null, time: null, skill: null, goal: null }; st.tools = null; st.safety = {}; }
      else if (t.dataset.safety) st.safety[gid] = t.dataset.safety;
      else {
        const k = t.dataset.control; if (!k) return;
        if (t.closest('.kf-fit')) fitOpen = true;
        const on = t.getAttribute('aria-pressed') === 'true', v = t.dataset.value;
        if (k === 'tools') { if (v === 'none') st.tools = on ? null : []; else { const cur = st.tools || []; st.tools = on ? cur.filter(x => x !== v) : cur.concat(v); } }
        else if (v === 'typed') st.c.budget = null;
        else { const opt = CTL[k].opts.find(o => o[1] === v); st.c[k] = on ? null : opt[2]; }
      }
      const y = window.scrollY; save(); rerender(); window.scrollTo(0, y);
    });
  }
  // Homepage: get a student to one expert answer in seconds.
  // Real shortcuts to tap, a one-line optional situation, and one sample answer that shows what they'll get.
  function homePanel(view, starters, sampleQ) {
    const box = document.createElement('div');
    box.className = 'kf kf-home';
    const label = (k) => { const o = CTL[k].opts.find(o => o[2] === st.c[k]); return o ? o[0] : st.c[k] != null ? '$' + st.c[k] : 'Any'; };
    const sample = () => {
      const f = K && K.search(sampleQ);
      if (!f || f.kind !== 'guide' || f.guide.converted) return '';
      const g = f.guide, res = K.recommend(g, sit(g), f.words), l = res.best;
      if (!l) return '';
      const r = l.r, href = '#/s/' + enc(g.id) + '/' + enc(sampleQ);
      return `<section class="kf-sample" aria-label="Example answer"><p class="kf-eyebrow">Example: what you get when you search “${esc(sampleQ)}”</p>
        <div class="best" style="--c:var(--kf-red)"><span class="kick">Your shortcut <span class="pill p-${l.status}">${esc(pillFor(g, l))}</span></span>
        <span class="h3">${r.title}</span>
        <span class="facts"><span>${money(l.cost)}</span> <span>${timeFact(r)}</span> <span>${LEVEL[r.level]}</span></span>
        ${g.safety ? `<p class="req block"><b>Safety check first:</b> ${g.safety.q}</p>` : ''}
        <ol class="steps">${r.steps.slice(0, 3).map(x => `<li>${linkify(x)}</li>`).join('')}</ol>
        ${r.check ? `<p class="ok"><b>How you know it worked:</b> ${r.check}</p>` : ''}
        <a class="open" href="${href}">Open the full shortcut, with ${g.routes.length} routes →</a></div></section>`;
    };
    const draw = () => {
      // Right under the search bar: one plain line that says what it does. Once set, it shows the answers.
      const set = [st.c.goal != null && label('goal'), st.c.budget != null && label('budget'), st.c.time != null && label('time')].filter(Boolean);
      const sum = set.length ? `Fitted to you: <b>${set.join(' · ')}</b> <span class="kf-edit">Change</span>` : `Fit results to your goal, budget and time <span class="kf-edit">Choose</span>`;
      box.innerHTML = `<details class="kf-sit kf-fit"><summary>${sum}</summary>
        <div class="fit-body">` +
        Object.entries(CTL).filter(([k]) => k !== 'skill').map(([k, c]) => `<fieldset class="q"><legend>${c.label}</legend><div class="chips">${c.opts.map(([lab, val, n]) => `<button type="button" class="chip" data-control="${k}" data-value="${val}" aria-pressed="${st.c[k] === n}">${lab}</button>`).join('')}${k === 'budget' && st.c.budget != null && !c.opts.some(o => o[2] === st.c.budget) ? `<button type="button" class="chip" data-control="budget" data-value="typed" aria-pressed="true">$${st.c.budget}</button>` : ''}</div></fieldset>`).join('') +
        `<p class="hint">Optional. Every shortcut is picked to fit these. Your answers stay on this device. ${set.length ? '<button type="button" class="linkish" data-reset="1">Clear my answers</button>' : ''}</p></div></details>` +
        `<nav class="kf-starters" aria-label="Popular shortcuts"><p class="kf-eyebrow">Popular shortcuts</p>${starters.map(t => `<a class="kf-starter" href="#/search/${enc(t.q)}">${esc(t.label)}</a>`).join('')}</nav>` + sample();
    };
    box.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.reset) { st.c = { budget: null, time: null, skill: null, goal: null }; st.tools = null; st.safety = {}; }
      else {
        const k = t.dataset.control, v = t.dataset.value, on = t.getAttribute('aria-pressed') === 'true';
        if (v === 'typed') st.c.budget = null; else { const opt = CTL[k].opts.find(o => o[1] === v); st.c[k] = on ? null : opt[2]; }
      }
      save(); draw();
      const d = box.querySelector('.kf-sit'); if (d) d.open = true;
    });
    draw();
    view.prepend(box);
  }
  root.KHFinder = { init, target, shortcut, choose, homePanel, linkify, links: () => LINKS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
