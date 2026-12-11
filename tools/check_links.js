// Weekly link check: visits every link in data/entries.csv (url and reference_urls).
// Usage: node tools/check_links.js [--out links_report.md] [--only G-0001,G-0002]
// Writes a Markdown report. Exits 0 always; the workflow reads the counts from the report's first line.
// "Broken" means the page is gone (404/410) or the site does not exist. Sites that block robots
// (403, 429) or are down for a moment (5xx, timeout) are listed separately as "check by hand".
const fs = require('fs');
const path = require('path');
const { parseCSV } = require('../js/csv.js');

const argv = process.argv.slice(2);
const opt = k => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : null; };
const out = opt('out') || 'links_report.md';
const only = opt('only') ? new Set(opt('only').split(',')) : null;

const entries = parseCSV(fs.readFileSync(path.join(__dirname, '..', 'data/entries.csv'), 'utf8'))
  .filter(e => !only || only.has(e.id));
const links = new Map(); // url -> [entry ids]
for (const e of entries) {
  const found = [e.url, ...String(e.reference_urls || '').split(/[;\s]+/)].filter(u => /^https?:\/\//.test(u || ''));
  for (const u of found) { if (!links.has(u)) links.set(u, []); if (!links.get(u).includes(e.id)) links.get(u).push(e.id); }
}

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 KnowHowLinkCheck';
async function visit(url) {
  for (const method of ['HEAD', 'GET']) {
    try {
      const r = await fetch(url, { method, redirect: 'follow', headers: { 'user-agent': UA, accept: 'text/html,*/*' }, signal: AbortSignal.timeout(20000) });
      if (r.body) r.body.cancel().catch(() => {});
      // Some sites reject HEAD; only trust a HEAD answer when it is a success.
      if (method === 'HEAD' && !r.ok) continue;
      return { status: r.status, final: r.url };
    } catch (err) {
      if (method === 'GET') {
        const code = err.cause && err.cause.code;
        if (code === 'ENOTFOUND') return { status: 'no such site' };
        return { status: err.name === 'TimeoutError' ? 'timeout' : (code || err.message) };
      }
    }
  }
}
const kind = s => (s === 404 || s === 410 || s === 'no such site') ? 'broken' : (typeof s === 'number' && s < 400) ? 'ok' : 'hand';

(async () => {
  const urls = [...links.keys()];
  const results = new Map();
  let next = 0;
  async function worker() {
    while (next < urls.length) {
      const u = urls[next++];
      let r = await visit(u);
      if (kind(r.status) !== 'ok') { await new Promise(res => setTimeout(res, 3000)); r = await visit(u); } // one retry
      results.set(u, r);
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));

  const rows = k => urls.filter(u => kind(results.get(u).status) === k);
  const broken = rows('broken'), hand = rows('hand');
  const line = u => `| ${links.get(u).join(', ')} | ${u} | ${results.get(u).status} |`;
  let md = `Checked ${urls.length} links in ${entries.length} entries: ${broken.length} broken, ${hand.length} to check by hand.\n\n`;
  md += `Run on ${new Date().toISOString().slice(0, 10)}. Fix links in the master workbook, then publish as usual.\n\n`;
  md += `## Broken (page gone or site does not exist)\n\n`;
  md += broken.length ? `| Entry | Link | Result |\n|---|---|---|\n${broken.map(line).join('\n')}\n\n` : 'None.\n\n';
  md += `## Check by hand (the site blocked the robot, was slow, or had an error)\n\n`;
  md += `These often work fine in a normal browser. Open each one; only fix it if it is really wrong.\n\n`;
  md += hand.length ? `| Entry | Link | Result |\n|---|---|---|\n${hand.map(line).join('\n')}\n` : 'None.\n';
  fs.writeFileSync(out, md);
  console.log(md.split('\n')[0]);
})();
