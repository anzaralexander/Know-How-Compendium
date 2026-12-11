// Student simulator, step 3: turn grades.json into report.md.
// Usage: node report.js runs/<name> [--compare runs/<older>]
const fs = require('fs');
const path = require('path');
const { args } = require('./lib');

const A = args(process.argv);
const dir = path.resolve(process.argv[2] || '.');
const load = d => JSON.parse(fs.readFileSync(path.join(d, 'grades.json'), 'utf8'));
const personas = new Map(JSON.parse(fs.readFileSync(path.join(__dirname, 'personas.json'), 'utf8')).personas.map(p => [p.id, p]));
const run = JSON.parse(fs.readFileSync(path.join(dir, 'transcripts.json'), 'utf8'));
const G = load(dir);
const CRIT = [['answer_first', 'Answer at the top'], ['steps_on_page', 'Steps on the page'], ['fits_situation', 'Fits budget, time, skill, tools'],
  ['safety_first', 'Safety stop first (dangerous topics)'], ['alternatives', 'Alternatives and what changes'], ['next_step_clear', 'Clear next step'], ['done_or_first_step', 'Says if done or first step, and how to tell']];

function stats(G) {
  const n = G.length;
  const useful = G.filter(g => g.useful).length;
  const pass = G.filter(g => CRIT.every(([k]) => g[k] && g[k] !== 'no')).length;
  const wua = G.reduce((s, g) => s + g.would_use_again, 0) / n;
  return { n, useful, pass, wua };
}
const s = stats(G);
const pct = (a, b) => `${a} of ${b} (${Math.round(100 * a / b)}%)`;
let md = `# Simulated student test: ${path.basename(dir)}\n\nSite tested: \`${run.site}\` · run ${run.ran.slice(0, 16).replace('T', ' ')} UTC · ${s.n} simulated students · graded by ${G[0].graded_by || 'Claude'}\n\n`;
md += `## The two numbers\n\n| Measure | This run | Real students, Dec 2026 | Target |\n|---|---|---|---|\n`;
md += `| Searches that found a useful answer | ${pct(s.useful, s.n)} | 8 of 20 (40%) own searches | 15 of 20 (75%) |\n`;
md += `| Would use again (estimate, 1 to 5) | ${s.wua.toFixed(1)} | 3.9 | 4.3 |\n`;
md += `| Passed every checklist question | ${pct(s.pass, s.n)} | not measured | |\n\n`;
md += `Compare runs with each other, not with real students: simulated students are harsher than real ones on "would use again", and they include searches the site was never built for.\n\n`;
if (A.compare) {
  const o = stats(load(path.resolve(A.compare)));
  md += `Previous run (${path.basename(A.compare)}): useful ${o.useful} of ${o.n}, would use again ${o.wua.toFixed(1)}, full pass ${o.pass} of ${o.n}.\n\n`;
}
md += `## Checklist results\n\n| Question | Yes | No |\n|---|---|---|\n`;
for (const [k, label] of CRIT) md += `| ${label} | ${G.filter(g => g[k] === 'yes').length} | ${G.filter(g => g[k] === 'no').length}${G.some(g => !g[k]) ? ' (not graded)' : ''} |\n`;

const byType = {};
for (const g of G) if (g.problem_type !== 'none') (byType[g.problem_type] = byType[g.problem_type] || []).push(g);
const order = Object.entries(byType).sort((a, b) => (b[0] === 'safety') - (a[0] === 'safety') || b[1].length - a[1].length);
md += `\n## Fix list (safety first, then most common)\n\n`;
let i = 1;
for (const [type, gs] of order) {
  md += `### ${i++}. ${type} (${gs.length} student${gs.length > 1 ? 's' : ''})\n\n`;
  for (const g of gs) md += `- **${g.id}** “${personas.get(g.id).typed}”: ${g.problem}${g.fix ? ` **Fix:** ${g.fix}` : ''}\n`;
  md += '\n';
}
md += `## Every student\n\n| ID | Typed | Useful | Again | What they'd say | Expert would add |\n|---|---|---|---|---|---|\n`;
for (const g of G) md += `| ${g.id} | ${personas.get(g.id).typed} | ${g.useful ? 'Yes' : 'No'} | ${g.would_use_again} | ${g.student_says.replace(/\|/g, '/')} | ${(g.expert_gap || '').replace(/\|/g, '/')} |\n`;
md += `\n## Limits of simulated students\n\n- They catch dead ends, missing steps, wrong matches and safety gaps well.\n- They can't tell what real teenagers find boring, confusing or worth coming back for. The "would use again" number is an estimate, not a measurement.\n- AI graders tend to like AI-written text. The grader is told to reward getting the student to their goal, not polish, but this bias remains.\n- Personas are drawn from 10 real responses, so topics are skewed toward cars, apps, money and jobs.\n- Real students stay the final check: once a month or once a release.\n`;
fs.writeFileSync(path.join(dir, 'report.md'), md);
console.log(md.split('## Checklist')[0]);
