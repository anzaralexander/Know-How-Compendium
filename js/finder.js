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
    budget: { label: 'Budget', opts: [['Free', 'free', 0], ['Under $25', '25', 25], ['Under $100', '100', 100], ['Any', 'any', Infinity]] },
    time: { label: 'Time', opts: [['Under 1 hr', 'hour', 60], ['A day', 'day', 480], ['Longer', 'longer', Infinity]] },
    skill: { label: 'Experience', opts: [['Never done this', 'none', 0], ['Done it before', 'some', 1], ['Confident doing it', 'experienced', 2]] }
  };
  const LEVEL = ['No experience needed', 'Some experience', 'Experienced'];
  const STATUS = { fits: 'Fits your situation', check: 'Fits if you have what it needs', cond: 'May exceed your budget: confirm cost first', over: 'Over your budget', blocked: 'Needs something you don’t have', unsafe: 'Not safe right now' };
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const enc = encodeURIComponent;

  let st = { c: { budget: null, time: null, skill: null }, tools: null, safety: {} };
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
  const toolsOf = (g, r) => r.tools.map(k => (g.items[k] || D.TOOLS[k]).need);
  const src = r => r.src.length ? `<p class="src"><b>Sources:</b> ${r.src.map(([l, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}</a>`).join('')}</p>` : '';
  const sit = g => ({ budget: st.c.budget, time: st.c.time, exp: st.c.skill, tools: st.tools, safety: st.safety[g.id] || 'no' });

  function controls(g) {
    let h = '<h2>Your situation</h2><p class="hint">Optional. No account or personal information needed; your answers stay on this device.</p>';
    for (const [k, c] of Object.entries(CTL)) h += `<fieldset class="q"><legend>${c.label}</legend><div class="chips">${c.opts.map(([lab, val, n]) => `<button type="button" class="chip" data-control="${k}" data-value="${val}" aria-pressed="${st.c[k] === n}">${lab}</button>`).join('')}${k === 'budget' && st.c.budget != null && !c.opts.some(o => o[2] === st.c.budget) ? `<button type="button" class="chip" data-control="budget" data-value="typed" aria-pressed="true">$${st.c.budget} (from your search)</button>` : ''}</div></fieldset>`;
    const tools = Object.entries(D.TOOLS).concat(Object.entries(g.items).filter(([k, t]) => !t.access));
    h += `<fieldset class="q"><legend>Tools on hand</legend><div class="chips">${tools.map(([k, t]) => `<button type="button" class="chip" data-control="tools" data-value="${k}" aria-pressed="${!!(st.tools && st.tools.includes(k))}">${esc(t.label)}</button>`).join('')}<button type="button" class="chip" data-control="tools" data-value="none" aria-pressed="${!!(st.tools && !st.tools.length)}">None of these</button></div></fieldset>`;
    return h + '<button type="button" class="chip" data-reset="1">Clear my answers</button>';
  }
  // Every route is a dropdown. The best one is open at the top; the rest follow in rank order, closed.
  function routeCard(g, l, best, res, rank) {
    const c = COLORS[g.routes.indexOf(l.r)] || 'var(--kf-mute)', r = l.r;
    const pill = `<span class="pill p-${l.status}">${STATUS[l.status]}</span>`;
    const label = best ? (res.noMatch ? 'Closest option (not a match yet)' : res.partial ? 'Closest match' : 'Your shortcut') : 'Option ' + rank;
    const needMain = l.needs.length ? 'Missing' : !r.tools.length ? 'Nothing extra' : st.tools ? 'You have it' : 'See below';
    const needSub = l.needs.length ? l.needs.join('; ') : toolsOf(g, r).join(', ');
    return `<details class="${best ? 'best' : 'rt'}" style="--c:${c}"${best ? ` open data-sim="${res.noMatch || res.partial ? 'closest' : 'shortcut'}"` : ''}>
      <summary><span class="kick">${label} ${pill} <span class="pill ${r.done ? 'p-fits' : 'p-cond'}">${r.done ? 'Completes the goal' : 'First step'}</span></span>
        <span class="${best ? 'h3' : 'h5'}">${r.title}</span>
        <span class="facts"><span>${money(l.cost)}</span><span>${span(r.time)}</span><span>${LEVEL[r.level]}</span>${l.needs.length ? `<span>Needs: ${l.needs.join('; ')}</span>` : ''}</span></summary>
      <p class="gets">You get: ${r.gets}</p>
      <div class="metro">
        <div class="stn"><b>Cost</b><i></i><span>${money(l.cost)}</span></div>
        <div class="stn"><b>Time</b><i></i><span>${span(r.time)}</span></div>
        <div class="stn"><b>Experience</b><i></i><span>${LEVEL[r.level]}</span></div>
        <div class="stn"><b>You need</b><i></i><span>${needMain}</span><small>${needSub}</small></div>
      </div>
      ${l.notes.length ? `<ul class="why">${l.notes.map(([k, t]) => `<li class="${k}">${t}</li>`).join('')}</ul>` : ''}
      ${r.requires ? `<p class="req"><b>Before you start:</b> ${linkify(r.requires)}</p>` : ''}
      <ol class="steps">${r.steps.map(x => `<li>${linkify(x)}</li>`).join('')}</ol>
      ${r.check ? `<p class="trade" style="background:var(--kf-fit)"><b>How you know it worked:</b> ${r.check}${r.done || !r.next ? '' : ` <br><b>Then:</b> ${r.next}`}</p>` : ''}
      ${r.mistake ? `<p class="note"><b>Common mistake:</b> ${r.mistake}</p>` : ''}
      ${r.tradeoff ? `<p class="trade"><b>Trade-off:</b> ${r.tradeoff}</p>` : ''}
      ${r.costNote ? `<p class="note"><b>Cost:</b> ${r.costNote}</p>` : ''}${r.timeNote ? `<p class="note"><b>Time:</b> ${r.timeNote}</p>` : ''}
      <p class="note"><b>Risk:</b> ${r.risk}.${g.safety ? ' If the answer to the safety check above becomes yes, stop and follow the safety steps.' : ''}</p>
      ${src(r)}</details>`;
  }
  function shortcut(view, id, q, missedLink) {
    const g = D.GUIDES.find(x => x.id === id);
    if (!g || g.converted) { location.replace('#/e/' + enc(id)); return; }
    const found = K.search(q), mine = found.kind === 'guide' && found.guide === g;
    const s = sit(g), res = K.recommend(g, s, mine ? found.words : null);
    res.partial = mine && !!found.closest;
    let h = `<div class="ghead"><div class="idline">${g.proposedNew ? 'New guide, proposed (no ID yet)' : esc(g.id)} · ${g.type}${g.proposedNew ? '' : ` · <a href="#/e/${enc(g.id)}">See the full entry</a>`}</div><h2>${g.title}</h2><p>${g.summary}</p></div>`;
    if (res.partial) h += `<div class="alert near"><b>Closest guide we have.</b> It doesn’t cover “${esc(found.missing.join(' '))}”, so check that it fits your problem. ${missedLink(q)}</div>`;
    if (g.safety) h += `<div class="safe" data-sim="safety"><p>Safety check: ${g.safety.q}</p><div class="chips">${[['No', 'no'], ['Yes', 'yes'], ['Not sure', 'unsure']].map(([l, v]) => `<button type="button" class="chip${v !== 'no' ? ' y' : ''}" data-safety="${v}" aria-pressed="${st.safety[g.id] === v}">${l}</button>`).join('')}</div></div>`;
    if (res.stop) h += `<div class="alert stop"><h3>${res.stop === 'unsure' ? 'Not sure? Treat it as a yes' : 'Stop here first'}</h3><p><b>${g.safety.stop}</b></p><p>${g.safety.why}</p>${res.best ? `<p class="note">Only the safe options are shown below.${g.safety.keepNote ? ' ' + g.safety.keepNote : ''}</p>` : ''}</div>`;
    if (res.best) {
      if (res.noMatch) h += `<div class="alert near"><b>Nothing fits everything you picked yet.</b> To make it work you would need: ${res.best.needs.join('; ')}. The closest option is below.</div>`;
      h += routeCard(g, res.best, true, res);
      let adj = res.stop ? [] : K.adjustments(g, s, found.words).map(a => `<li><b>${a.label}:</b> ${a.route.title}</li>`);
      if (!adj.length) adj = res.others.filter(l => l.needs.length).map(l => `<li><b>With ${l.needs.join(' and ')}:</b> ${l.r.title}</li>`).slice(0, 3);
      if (adj.length) h += `<div class="adj"><h4>What changes if you adjust</h4><ul>${adj.join('')}</ul></div>`;
      if (res.others.length) h += '<div class="others"><h4 class="sec">Other routes, best first</h4>' + res.others.map((l, i) => routeCard(g, l, false, res, i + 2)).join('') + '</div>';
    }
    if (!res.partial) h += missedLink(q, 'answer');
    view.innerHTML = `<div class="kf"><p class="crumbs"><a href="#/all/${enc(q)}">← All results for “${esc(q)}”</a></p><div class="kf-grid"><form class="ctl" onsubmit="return false" aria-label="Your situation">${controls(g)}</form><div class="kf-result" aria-live="polite">${h}</div></div></div>`;
    bind(view, () => shortcut(view, id, q, missedLink));
  }
  function choose(view, q, missedLink) {
    const r = K.search(q);
    if (r.kind !== 'choose') { location.replace('#/all/' + enc(q)); return; }
    view.innerHTML = `<div class="kf"><div class="msg"><h3>Which do you mean?</h3>${r.options.map(o => `<a class="choice" data-sim="choice" href="${hrefFor(o, q)}">${esc(o.title)}<small>${esc(o.summary)}</small></a>`).join('')}<p class="note"><a href="#/all/${enc(q)}">See all results instead</a> · ${missedLink(q)}</p></div></div>`;
  }
  function bind(view, rerender) {
    view.querySelector('.kf').addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      const page = location.hash.match(/^#\/s\/([^/]+)/), gid = page && decodeURIComponent(page[1]);
      if (t.dataset.reset) { st.c = { budget: null, time: null, skill: null }; st.tools = null; st.safety = {}; }
      else if (t.dataset.safety) st.safety[gid] = t.dataset.safety;
      else {
        const k = t.dataset.control; if (!k) return;
        const on = t.getAttribute('aria-pressed') === 'true', v = t.dataset.value;
        if (k === 'tools') { if (v === 'none') st.tools = on ? null : []; else { const cur = st.tools || []; st.tools = on ? cur.filter(x => x !== v) : cur.concat(v); } }
        else if (v === 'typed') st.c.budget = null;
        else { const opt = CTL[k].opts.find(o => o[1] === v); st.c[k] = on ? null : opt[2]; }
      }
      save(); rerender();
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
        <div class="best" style="--c:var(--kf-red)"><span class="kick">Your shortcut <span class="pill p-${l.status}">${STATUS[l.status]}</span></span>
        <span class="h3">${r.title}</span>
        <span class="facts"><span>${money(l.cost)}</span><span>${span(r.time)}</span><span>${LEVEL[r.level]}</span></span>
        ${g.safety ? `<p class="req"><b>Safety check first:</b> ${g.safety.q}</p>` : ''}
        <ol class="steps">${r.steps.slice(0, 3).map(x => `<li>${linkify(x)}</li>`).join('')}</ol>
        ${r.check ? `<p class="trade" style="background:var(--kf-fit)"><b>How you know it worked:</b> ${r.check}</p>` : ''}
        <a class="open" href="${href}">Open the full shortcut, with ${g.routes.length} routes →</a></div></section>`;
    };
    const draw = () => {
      // Right under the search bar: one plain line that says what it does. Once set, it shows the answers.
      const set = [st.c.budget != null && label('budget'), st.c.time != null && label('time')].filter(Boolean);
      const sum = set.length ? `Fitted to you: <b>${set.join(' · ')}</b> <span class="kf-edit">Change ▾</span>` : `Fit results to your budget and time <span class="kf-edit">▾</span>`;
      box.innerHTML = `<details class="kf-sit"><summary>${sum}</summary>
        <p class="hint">Optional. Every shortcut is picked to fit these. Experience and tools are asked once you pick a task. Your answers stay on this device.</p>` +
        Object.entries(CTL).filter(([k]) => k !== 'skill').map(([k, c]) => `<fieldset class="q"><legend>${c.label}</legend><div class="chips">${c.opts.map(([lab, val, n]) => `<button type="button" class="chip" data-control="${k}" data-value="${val}" aria-pressed="${st.c[k] === n}">${lab}</button>`).join('')}${k === 'budget' && st.c.budget != null && !c.opts.some(o => o[2] === st.c.budget) ? `<button type="button" class="chip" data-control="budget" data-value="typed" aria-pressed="true">$${st.c.budget}</button>` : ''}</div></fieldset>`).join('') +
        (set.length ? '<button type="button" class="chip" data-reset="1">Clear my answers</button>' : '') + `</details>` +
        `<nav class="kf-starters" aria-label="Popular shortcuts"><p class="kf-eyebrow">Popular shortcuts</p>${starters.map(t => `<a class="kf-starter" href="#/search/${enc(t.q)}">${esc(t.label)}</a>`).join('')}</nav>` + sample();
    };
    box.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.reset) { st.c = { budget: null, time: null, skill: null }; st.tools = null; st.safety = {}; }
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
