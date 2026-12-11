// Know-How Shortcuts website: loads the CSV data, builds the search index
// and shows the homepage, search results, intent lists and entry pages.
(function () {
  const C = window.KNOWHOW_CONFIG;
  const S = window.KnowHowSearch;
  const view = document.getElementById('view');
  const form = document.getElementById('search-form');
  const input = document.getElementById('q');
  let index, entries, details, choices = new Map();

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Entry text may point to another entry as [G-0004]; show that as a link with the entry's title.
  const txt = s => esc(s).replace(/\[([GPFRD]-\d{4})\]/g, (m, id) => {
    const t = index && index.byId.get(id);
    return t ? `<a href="#/e/${id}">${esc(t.title)}</a>` : esc(id);
  });
  const safeUrl = u => (/^https?:\/\//i.test(u || '') ? u : '');
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return u; } };
  const list = s => String(s || '').split(';').map(x => x.trim()).filter(Boolean);
  const lines = s => String(s || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
  const TYPE_ORDER = { 'Quick Guide': 0, 'Learning Path': 1, 'Field Guide': 2, 'Resource': 3, 'Discovery': 4 };

  async function load() {
    const get = f => fetch(f, { cache: 'no-cache' }).then(r => {
      if (!r.ok) throw new Error(f + ' ' + r.status);
      return r.text();
    }).then(window.parseCSV);
    const [e, syn, fd, ch] = await Promise.all([get('data/entries.csv'), get('data/synonyms.csv'), get('data/field_details.csv'),
      get('data/choices.csv').catch(() => [])]);
    entries = e.filter(x => (x.status || 'Published') === 'Published');
    details = new Map(fd.map(d => [d.id, d]));
    index = S.buildIndex(entries, syn, fd);
    choices = S.buildChoices(ch, index);
    if (C.finder && window.KHFinder) window.KHFinder.init(entries); // shortcut finder (js/finder.js)
    document.getElementById('data-version').textContent = C.dataVersion + ` · ${entries.length} entries`;
  }

  // ---------- small view helpers ----------
  function card(e) {
    const blurb = e.summary || e.first_step;
    const meta = [e.level, e.cost, e.region === 'AZ' ? 'Arizona only' : ''].filter(Boolean).join(' · ');
    return `<li class="card">
      <span class="type type-${esc(e.type.split(' ')[0].toLowerCase())}">${esc(e.type)}</span>
      <a class="card-title" href="#/e/${esc(e.id)}">${esc(e.title)}</a>
      ${blurb ? `<p>${esc(blurb)}</p>` : ''}
      ${meta ? `<p class="meta">${esc(meta)}</p>` : ''}
    </li>`;
  }
  // One friendly line for an empty search, picked from config, never for a search that sounds like trouble or danger.
  function noResultJoke(q) {
    const jokes = C.noResultJokes || [], stop = new Set(String(C.noJokeWords || '').split(/\s+/));
    const words = String(q).toLowerCase().split(/[^a-z0-9]+/);
    if (!jokes.length || words.some(w => stop.has(w))) return '';
    let h = 0; for (const ch of String(q)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return `<p class="joke">${esc(jokes[h % jokes.length])}</p>`;
  }
  // The feedback form link. 'answer' is the short line under an answer page; the default is for result lists.
  let lastQ = '';
  function missedLink(q, kind) {
    if (!C.missedSearchFormUrl) return '';
    const url = C.missedSearchFormUrl.replace('{q}', encodeURIComponent(q || ''));
    if (kind === 'answer') return `<p class="missed fb">Did this help? <a href="${esc(url)}" target="_blank" rel="noopener">👎 Not really: tell us what was missing</a>. Anonymous, 1 minute.</p>`;
    return `<p class="missed">Didn't find what you needed? <a href="${esc(url)}" target="_blank" rel="noopener">Tell us what you searched for</a>. It's anonymous.</p>`;
  }
  function tiles() {
    return `<nav class="tiles" aria-label="Browse by goal">${C.intents.map(i =>
      `<a class="tile" href="#/intent/${encodeURIComponent(i.name)}"><span aria-hidden="true">${i.icon}</span>${esc(i.name)}</a>`).join('')}</nav>`;
  }
  // The Resource entry for a URL, so a guide can say what its starting site does.
  const normUrl = u => String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
  let byUrl;
  function resourceFor(e) {
    if (!byUrl) { byUrl = new Map(); for (const x of entries) if (x.type === 'Resource' && x.url && !byUrl.has(normUrl(x.url))) byUrl.set(normUrl(x.url), x); }
    const r = byUrl.get(normUrl(e.url));
    return r && r.id !== e.id ? r : null;
  }
  function moreList(items, shown, label) {
    if (items.length <= shown) return `<ul class="cards">${items.map(card).join('')}</ul>`;
    return `<ul class="cards">${items.slice(0, shown).map(card).join('')}</ul>
      <details class="more"><summary>${esc(label)} (${items.length - shown} more)</summary><ul class="cards">${items.slice(shown).map(card).join('')}</ul></details>`;
  }
  function setTitle(t) { document.title = t ? `${t} · Know-How Shortcuts` : 'Know-How Shortcuts'; }

  // ---------- pages ----------
  function home() {
    setTitle('');
    lastQ = '';
    input.value = '';
    const pop = C.popular.map(id => index.byId.get(id)).filter(Boolean);
    if (C.finder && window.KHFinder) {
      // Search first, then real shortcuts to tap, one optional situation line and an example answer. Browsing by goal comes last.
      view.innerHTML = `<h2 class="also">Or browse by goal</h2>` + tiles();
      window.KHFinder.homePanel(view, C.starters || [], C.sampleShortcut || 'check engine light');
      return;
    }
    view.innerHTML = tiles() + (pop.length ? `<section class="popular"><h2>Popular starting points</h2><ul class="plain">${pop.map(e =>
      `<li><a href="#/e/${esc(e.id)}">${esc(e.title)}</a></li>`).join('')}</ul></section>` : '');
  }

  const choicesFor = q => S.choicesFor(choices, q);
  const choiceHref = (q, i, c) => c.ids.length === 1 ? `#/e/${esc(c.ids[0])}` : `#/pick/${encodeURIComponent(i)}/${encodeURIComponent(q)}`;
  function whichDoYouMean(q, cs) {
    return `<section class="choices" aria-label="Which do you mean?"><h2>Which do you mean?</h2>
      <div class="choice-list">${cs.map((c, i) => `<a class="choice" href="${choiceHref(q, i, c)}">${esc(c.label)}</a>`).join('')}</div></section>`;
  }

  function results(q, all) {
    // The shortcut finder answers first; anything it can't answer falls through to the normal results below.
    lastQ = q; // remembered before any redirect, so the feedback form gets what the student typed
    const to = !all && C.finder && window.KHFinder && window.KHFinder.target(q);
    if (to) { location.replace(to); return; }
    setTitle(q);
    lastQ = q;
    input.value = q;
    const r = S.search(index, q);
    const items = r.results.slice(0, 40).map(x => index.byId.get(x.id)).filter(Boolean);
    let html = '';
    const cs = choicesFor(q);
    if (cs && r.mode === 'all') {
      // A curated unclear search: ask what the student means instead of guessing one answer.
      html = whichDoYouMean(q, cs) + `<h2 class="also">All matches for “${esc(q)}”</h2>` + moreList(items, 5, 'More results') + missedLink(q);
      view.innerHTML = html;
      return;
    }
    if (r.mode === 'all') {
      const [best, ...rest] = items;
      const step = best.first_step || '';
      // Only recommend one answer when it clearly beats the next; otherwise the intent is ambiguous.
      const clear = r.results.length === 1 || r.results[0].score >= 1.3 * r.results[1].score;
      if (!clear) {
        html = `<p class="count">Top matches for “${esc(q)}”</p>` + moreList(items, 5, 'More results') + missedLink(q);
        if (r.results.length > 40) html += `<p class="meta">Showing the best 40. Add a word to narrow it down.</p>`;
        view.innerHTML = html;
        return;
      }
      html = `<p class="count">Best match for “${esc(q)}”</p>
        <div class="start-here"><span class="start-label">Start here</span>
          <span class="type">${esc(best.type)}</span>
          <a class="card-title" href="#/e/${esc(best.id)}">${esc(best.title)}</a>
          ${best.summary ? `<p>${esc(best.summary)}</p>` : ''}
          ${step ? `<p class="first"><strong>First step:</strong> ${esc(step)}</p>` : ''}
          <a class="open" href="#/e/${esc(best.id)}">Open the full guide →</a></div>`;
      if (rest.length) {
        html += `<h2 class="also">Other good options</h2>` + moreList(rest, 4, 'More results');
      }
      if (r.results.length > 40) html += `<p class="meta">Showing the best 40. Add a word to narrow it down.</p>`;
      html += missedLink(q);
    } else if (r.mode === 'closest') {
      html = `<p class="count">No exact match for “${esc(q)}”. Closest matches:</p><ul class="cards">${items.map(card).join('')}</ul>` + missedLink(q) + `<h2>Or start from a goal</h2>` + tiles();
    } else if (r.mode === 'navigate') {
      html = `<p class="count">Pick a goal to see what's here, or search for a task like <em>fix a flat tire</em> or <em>learn to code</em>.</p>` + tiles();
    } else {
      html = noResultJoke(q) + `<p class="count">Nothing yet for “${esc(q)}”.</p><p>Try one or two key words, such as <em>car</em>, <em>resume</em> or <em>robot</em>, or start from a goal below.</p>` + missedLink(q) + tiles();
    }
    view.innerHTML = html;
  }

  // One curated choice that leads to several entries.
  function pick(i, q) {
    const c = (choicesFor(q) || [])[+i];
    if (!c) { results(q); return; }
    setTitle(c.label);
    input.value = q;
    const items = c.ids.map(id => index.byId.get(id)).filter(Boolean);
    view.innerHTML = `<p class="crumbs"><a href="#/search/${encodeURIComponent(q)}">← Back to “${esc(q)}”</a></p><h2>${esc(c.label)}</h2>
      <ul class="cards">${items.map(card).join('')}</ul>`;
  }

  function intent(name) {
    setTitle(name);
    input.value = '';
    const items = entries
      .filter(e => list(e.intent).includes(name))
      .sort((a, b) => (TYPE_ORDER[a.type] - TYPE_ORDER[b.type]) || ((+a.priority || 3) - (+b.priority || 3)) || a.title.localeCompare(b.title));
    const groups = {};
    for (const e of items) (groups[e.type] = groups[e.type] || []).push(e);
    view.innerHTML = `<p class="crumbs"><a href="#/">Home</a></p><h2>${esc(name)}</h2>` +
      Object.keys(groups).map(t => `<h3>${esc(t)}s</h3>` + moreList(groups[t], 8, `Show all ${groups[t].length} ${t.toLowerCase()}s`)).join('');
  }

  function entry(id) {
    const moved = (C.moved || {})[id];
    if (moved && !index.byId.has(id)) { location.replace('#/e/' + moved); return; }
    const e = index.byId.get(id);
    if (!e) { view.innerHTML = `<p>That entry doesn't exist (anymore). <a href="#/">Go to the homepage</a>.</p>`; return; }
    setTitle(e.title);
    input.value = '';
    const url = safeUrl(e.url);
    const d = details.get(e.id);
    // Steps may be separated by new lines or by "; ", with or without "1." numbering.
    const steps = String(e.steps || '').split(/\n+|;\s+/).map(x => x.trim().replace(/^\d+[.)]\s*/, '')).filter(Boolean);
    const meta = [e.type, e.level, e.cost, e.region === 'AZ' ? 'Arizona only' : ''].filter(Boolean).join(' · ');
    let html = `<p class="crumbs"><a href="#/">Home</a></p><article class="entry">
      <h2>${esc(e.title)}</h2><p class="meta">${esc(meta)}</p>`;
    if (e.summary) html += `<p class="lead">${esc(e.summary)}</p>`;
    if (url) {
      const res = resourceFor(e);
      const what = res ? (res.summary || '') : '';
      html += `<section><h3>Where to start</h3><p class="start-link"><a class="primary-link" href="${esc(url)}" target="_blank" rel="noopener">${esc(e.url_label && e.url_label !== 'Starting reference' ? e.url_label : url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0])} ↗</a>${what ? `<span class="what">${esc(what)}</span>` : ''}</p></section>`;
    }
    if (e.first_step) html += `<section><h3>${steps.length ? 'First step' : 'What to do'}</h3><p>${txt(e.first_step)}</p></section>`;
    if (steps.length) html += `<section><h3>${e.type === 'Learning Path' ? 'The path' : 'Steps'}</h3><ol>${steps.map(s => `<li>${txt(s.charAt(0).toUpperCase() + s.slice(1))}</li>`).join('')}</ol></section>`;
    if (e.prompt) html += `<section><h3>Copy this prompt</h3><div class="prompt"><p id="prompt-text">${esc(e.prompt)}</p><button type="button" id="copy">Copy prompt</button></div></section>`;
    if (e.check) html += `<section class="note"><h3>Check before you act</h3><p>${txt(e.check)}</p></section>`;
    if (e.safety) html += `<section class="note safety"><h3>Safety</h3><p>${esc(e.safety)}</p></section>`;
    if (e.evidence) html += `<section><h3>How you know you can do it</h3><p>${esc(e.evidence)}</p></section>`;
    if (e.common_mistake) html += `<section class="note mistake"><h3>Common mistake</h3><p>${esc(e.common_mistake)}</p></section>`;
    if (e.why_this) html += `<section><h3>Why this one</h3><p>${esc(e.why_this)}</p></section>`;
    if (e.pro_tip) html += `<section class="tip"><h3>Pro tip</h3><p>${txt(e.pro_tip)}</p></section>`;
    if (d) {
      const rows = [['What the work involves', d.actual_work], ['Real deliverables', d.deliverables], ['Typical entry-level tasks', d.entry_level_tasks],
        ['Field vs office', d.field_vs_office], ['Industry tools (examples)', d.tools], ['Standards and references', d.standards],
        ['Organizations', d.organizations], ['What you learn in college', d.college_vs_work], ['What professionals still verify', d.professionals_still_verify]]
        .filter(r => r[1] && r[1] !== e.summary);
      html += `<section><h3>The field up close</h3><dl class="details">${rows.map(r => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join('')}</dl></section>`;
    }
    const related = list(e.related).map(r => index.byId.get(r)).filter(r => r && !(e.url && normUrl(r.url) === normUrl(e.url)));
    if (related.length) html += `<section><h3>Explore further</h3><ul class="plain">${related.map(r => `<li><a href="#/e/${esc(r.id)}">${esc(r.title)}</a></li>`).join('')}</ul></section>`;
    const refs = list(e.reference_urls).map(safeUrl).filter(Boolean);
    if (refs.length) html += `<p class="meta">Sources: ${refs.map((u, i) => `<a href="${esc(u)}" rel="noopener">${esc(host(u))}${refs.length > 1 ? ' ' + (i + 1) : ''}</a>`).join(', ')}</p>`;
    if (e.last_verified) html += `<p class="meta">Last checked ${esc(e.last_verified)}</p>`;
    html += missedLink(lastQ || e.title, 'answer') + `</article>`;
    view.innerHTML = html;
    const btn = document.getElementById('copy');
    if (btn) btn.addEventListener('click', () => {
      navigator.clipboard.writeText(e.prompt).then(() => { btn.textContent = 'Copied'; }, () => { btn.textContent = 'Select the text to copy'; });
    });
  }

  // ---------- routing ----------
  function route() {
    const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    if (h.startsWith('search/')) results(h.slice(7));
    else if (h.startsWith('all/')) results(h.slice(4), true);
    else if (C.finder && window.KHFinder && h.startsWith('s/')) { const m = h.slice(2).match(/^([^/]+)\/(.*)$/); if (m) { input.value = m[2]; setTitle(m[2]); lastQ = m[2]; window.KHFinder.shortcut(view, m[1], m[2], missedLink); } else home(); }
    else if (C.finder && window.KHFinder && h.startsWith('sc/')) { input.value = h.slice(3); setTitle(h.slice(3)); window.KHFinder.choose(view, h.slice(3), missedLink); }
    else if (h.startsWith('intent/')) intent(h.slice(7));
    else if (h.startsWith('pick/')) { const m = h.slice(5).match(/^(\d+)\/(.*)$/); if (m) pick(m[1], m[2]); else home(); }
    else if (h.startsWith('e/')) entry(h.slice(2));
    else home();
    document.body.classList.toggle('is-home', !h);
    // Pinned feedback line: on every page except the homepage, pre-filled with the current search.
    const top = document.getElementById('fb-top');
    if (top && C.missedSearchFormUrl) {
      const q = input.value.trim() || lastQ || document.title.split(' · ')[0];
      top.hidden = !h;
      const url = esc(C.missedSearchFormUrl.replace('{q}', encodeURIComponent(q)));
      top.innerHTML = `<span class="long">Didn't find what you needed? <a href="${url}" target="_blank" rel="noopener">Tell us what you searched for</a>. It's anonymous.</span><span class="short">Didn't find it? <a href="${url}" target="_blank" rel="noopener">Tell us</a> (anonymous).</span>`;
    }
    window.scrollTo(0, 0);
  }
  form.addEventListener('submit', ev => {
    ev.preventDefault();
    const q = input.value.trim();
    location.hash = q ? '#/search/' + encodeURIComponent(q) : '#/';
  });
  window.addEventListener('hashchange', route);

  load().then(route).catch(err => {
    view.innerHTML = `<p>Sorry, the data didn't load. Please refresh the page.</p>`;
    console.error(err);
  });
})();
