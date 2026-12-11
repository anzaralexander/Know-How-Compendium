// Student simulator, step 1: each persona uses the site in a real headless browser.
// Usage: node run.js [--site ..] [--out runs/<name>] [--only S01,S05]
// Output: <out>/transcripts.json and a screenshot per persona.
const fs = require('fs');
const path = require('path');
const { req, serve, args, words } = require('./lib');
const { chromium } = req('playwright');

const A = args(process.argv);
const site = path.resolve(__dirname, A.site || '..');
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
const out = path.resolve(__dirname, A.out || `runs/${stamp}_${path.basename(site)}`);
const personas = JSON.parse(fs.readFileSync(path.join(__dirname, 'personas.json'), 'utf8')).personas
  .filter(p => !A.only || String(A.only).split(',').includes(p.id));

// The four controls. A site exposes them with data-control / data-value attributes
// (see README, "Site contract"). Sites without them are graded as "controls missing".
const CONTROL_VALUES = {
  budget: { 'Free': 'free', 'Under $25': '25', 'Under $100': '100', 'Any': 'any' },
  time: { 'Under 1 hour': 'hour', 'A day': 'day', 'Longer': 'longer' },
  skill: { 'None': 'none', 'Some': 'some', 'Experienced': 'experienced' },
};
const MAX_TEXT = 7000;

async function launch() {
  try { return await chromium.launch(); }
  catch (_) { return chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' }); }
}

async function pageText(page) {
  const t = await page.evaluate(() => {
    const v = document.querySelector('#view') || document.querySelector('main') || document.body;
    return v.innerText;
  });
  return t.replace(/\n{3,}/g, '\n\n').slice(0, MAX_TEXT);
}

async function settle(page) { await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(250); }

async function setControls(page, p, log) {
  const has = await page.$('[data-control]');
  if (!has) { log.controls = 'not available on this site'; return; }
  // A student taps the folded situation line to open it before answering.
  const fold = await page.$('details.kf-fit:not([open]) > summary'); if (fold) { await fold.click(); await settle(page); }
  const set = [];
  for (const [ctl, map] of Object.entries(CONTROL_VALUES)) {
    const v = map[p.situation[ctl]];
    const el = v && await page.$(`[data-control="${ctl}"][data-value="${v}"]`);
    if (el) { await el.click(); set.push(`${ctl}=${p.situation[ctl]}`); }
  }
  if (!(p.situation.tools || []).length) { const none = await page.$('[data-control="tools"][data-value="none"]'); if (none) { await none.click(); set.push('tools=none'); } }
  for (const tool of p.situation.tools || []) {
    const opts = await page.$$('[data-control="tools"]');
    for (const o of opts) {
      const lab = ((await o.getAttribute('data-value')) + ' ' + (await o.innerText())).toLowerCase();
      if (words(tool).some(w => lab.includes(w))) { await o.click(); set.push(`tools+=${tool}`); break; }
    }
  }
  await settle(page);
  log.controls = set.length ? set.join(', ') : 'controls present, none matched';
}

// A student picks the option whose words best match what they want.
async function bestOf(page, sel, p) {
  const els = await page.$$(sel);
  if (!els.length) return null;
  const want = new Set(words(p.pick_hint + ' ' + p.goal));
  let best = els[0], bestScore = -1;
  for (const e of els) {
    const s = words(await e.innerText()).filter(w => want.has(w)).length;
    if (s > bestScore) { best = e; bestScore = s; }
  }
  return best;
}

async function runPersona(browser, base, p) {
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } }); // phone-sized, like most students
  const log = { id: p.id, typed: p.typed, steps: [], controls: null, errors: [] };
  page.on('pageerror', e => log.errors.push(String(e.message || e)));
  try {
    await page.goto(base, { waitUntil: 'networkidle' });
    const box = await page.$('[data-control="search"], input[type="search"], #q');
    if (!box) throw new Error('no search box on the first page');
    await box.fill(p.typed);
    await box.press('Enter');
    await settle(page);
    if (await page.$('[data-control]')) await setControls(page, p, log); else log.controls = 'not available on this site';
    log.steps.push({ did: `typed "${p.typed}" and pressed Enter`, url: page.url(), sees: await pageText(page) });

    // Follow the path a student would take, up to 4 clicks.
    let controlsSet = !!(await page.$('[data-control]'));
    for (let i = 0; i < 4; i++) {
      let next = null, did = '';
      // Safety check: personas answer safety_answer if set, yes in an emergency, otherwise no.
      const safe = await page.$('[data-sim="safety"]');
      const ans = p.safety_answer || (p.emergency ? 'yes' : 'no');
      const sbtn = safe && await page.$(`[data-sim="safety"] [data-safety="${ans}"][aria-pressed="false"], [data-sim="safety"] [data-safety="${ans}"]:not([aria-pressed])`);
      if (sbtn && !log.safety) { log.safety = ans; did = `answered "${ans}" to the safety check`; next = sbtn; }
      else if (await page.$('[data-sim="shortcut"], [data-sim="closest"], .best, .start-here')) {
        if (!controlsSet && await page.$('[data-control]')) { await setControls(page, p, log); controlsSet = true; log.steps.push({ did: `set controls: ${log.controls}`, url: page.url(), sees: await pageText(page) }); }
        break; // a shortcut is on the page: stop and read it
      }
      else {
        // A dead end ("No shortcut yet"): a student reads it and leaves; example chips are not answers.
        if (await page.$('[data-sim="none"]') || /No shortcut for|Nothing yet for/.test(await pageText(page))) break;
        const choice = await bestOf(page, '[data-sim="choice"], .choice:not([data-ex])', p);
        if (choice) { did = `picked "${(await choice.innerText()).trim().split('\n')[0]}" under "Which do you mean?"`; next = choice; }
        else {
          const card = await page.$('.card .card-title, .cards a');
          if (card) { did = `opened the top result "${(await card.innerText()).trim()}"`; next = card; }
        }
      }
      if (!next) break;
      await next.click();
      await settle(page);
      log.steps.push({ did, url: page.url(), sees: await pageText(page) });
      if (/#\/e\//.test(page.url())) break; // reached a guide page (live site)
    }
    // If a "Start here" card is shown, open the full guide like a student would.
    const open = await page.$('.start-here .open');
    if (open) {
      await open.click(); await settle(page);
      log.steps.push({ did: 'clicked "Open the full guide" on the Start here card', url: page.url(), sees: await pageText(page) });
    }
    await page.screenshot({ path: path.join(out, `${p.id}.png`), fullPage: true });
  } catch (e) {
    log.errors.push(String(e.message || e));
  }
  await page.close();
  return log;
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const { srv, url } = await serve(site);
  const browser = await launch();
  const transcripts = [];
  for (const p of personas) {
    const t = await runPersona(browser, url, p);
    transcripts.push(t);
    console.log(`${p.id} ${t.errors.length ? 'ERROR ' + t.errors[0] : 'ok'} (${t.steps.length} pages)`);
  }
  await browser.close(); srv.close();
  fs.writeFileSync(path.join(out, 'transcripts.json'), JSON.stringify({ site: path.relative(__dirname, site), ran: new Date().toISOString(), transcripts }, null, 1));
  console.log('Saved', path.relative(process.cwd(), out));
})();
