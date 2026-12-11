// Shared helpers for the student simulator.
const fs = require('fs');
const path = require('path');
const http = require('http');

function req(name) {
  try { return require(name); } catch (_) {}
  // Fallback for machines where the package is installed globally.
  const { execSync } = require('child_process');
  const root = execSync('npm root -g').toString().trim();
  return require(path.join(root, name));
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.csv': 'text/csv', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
// Minimal static server so the site runs exactly as students get it.
function serve(dir) {
  return new Promise(resolve => {
    const srv = http.createServer((q, r) => {
      let p = decodeURIComponent(q.url.split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(dir, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
      if (!f.startsWith(path.resolve(dir))) { r.writeHead(403); return r.end(); }
      fs.readFile(f, (err, buf) => {
        if (err) { r.writeHead(404); return r.end('not found'); }
        r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
        r.end(buf);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, url: `http://127.0.0.1:${srv.address().port}/` }));
  });
}

function args(argv) {
  const a = {};
  for (let i = 2; i < argv.length; i++) {
    if (argv[i].startsWith('--')) { const k = argv[i].slice(2); const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; a[k] = v; }
  }
  return a;
}

const STOP = new Set('the and for with you your can are that this from have has not any car in on of to a an'.split(' '));
const words = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w));

module.exports = { req, serve, args, words };
