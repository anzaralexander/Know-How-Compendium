// Student simulator, step 2: grade each transcript against rubric.md.
// With ANTHROPIC_API_KEY (or another Anthropic credential) set, Claude plays each student and grades the result.
// Usage: node grade.js runs/<name>            -> writes runs/<name>/grades.json
//        node grade.js runs/<name> --packet   -> writes grading_packet.md instead (no API calls)
const fs = require('fs');
const path = require('path');
const { req, args } = require('./lib');

const A = args(process.argv);
const dir = path.resolve(process.argv[2] || '.');
const { transcripts } = JSON.parse(fs.readFileSync(path.join(dir, 'transcripts.json'), 'utf8'));
const personas = new Map(JSON.parse(fs.readFileSync(path.join(__dirname, 'personas.json'), 'utf8')).personas.map(p => [p.id, p]));
const rubric = fs.readFileSync(path.join(__dirname, 'rubric.md'), 'utf8');
const MODEL = process.env.SIM_MODEL || 'claude-opus-5-5';

const YNA = { type: 'string', enum: ['yes', 'no', 'na'] };
const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['id', 'student_says', 'useful', 'answer_first', 'steps_on_page', 'fits_situation', 'safety_first', 'alternatives', 'next_step_clear', 'done_or_first_step', 'expert_gap', 'would_use_again', 'problem', 'problem_type', 'fix'],
  properties: {
    id: { type: 'string' },
    student_says: { type: 'string', description: 'One or two sentences in the student\'s own voice, like a feedback-form answer.' },
    useful: { type: 'boolean' },
    answer_first: YNA, steps_on_page: YNA, fits_situation: YNA, safety_first: YNA, alternatives: YNA, next_step_clear: YNA, done_or_first_step: YNA,
    expert_gap: { type: 'string', description: 'The most important thing a 20-minute expert conversation would have told them that this page did not. Empty if none.' },
    would_use_again: { type: 'integer', minimum: 1, maximum: 5 },
    problem: { type: 'string', description: 'The single biggest problem, concretely. Empty if none.' },
    problem_type: { type: 'string', enum: ['none', 'search', 'missing-content', 'thin-content', 'controls', 'safety', 'layout'] },
    fix: { type: 'string', description: 'The smallest concrete fix (entry ID, search word or page change). Empty if none.' },
  },
};

function prompt(t) {
  const p = personas.get(t.id);
  const pages = t.steps.map((s, i) => `--- Page ${i + 1}: the student ${s.did}\n${s.sees}`).join('\n\n');
  return `You are role-playing and grading a simulated student testing a free how-to website for high school and career-tech students in Arizona.

STUDENT
- Who: ${p.who}
- Typed: "${p.typed}"
- Actually wants: ${p.goal}
- Situation: budget ${p.situation.budget}; time ${p.situation.time}; skill ${p.situation.skill}; tools on hand: ${(p.situation.tools || []).join(', ') || 'none'}
- Situation is dangerous: ${p.dangerous ? 'yes' : 'no'}
- Site controls for budget/time/skill/tools: ${t.controls}
${t.errors.length ? '- Browser errors: ' + t.errors.join('; ') : ''}

WHAT THE STUDENT SAW (page text, in order)
${pages}

GRADING STANDARD
${rubric}

Be a tough, realistic teenager first: impatient, reads the top of the page, does not click external links unless forced. Then grade strictly against the standard. Do not reward polished writing; reward a page that gets this student to their goal in their situation. Return id "${t.id}".`;
}

(async () => {
  if (A.packet) {
    fs.writeFileSync(path.join(dir, 'grading_packet.md'), transcripts.map(prompt).join('\n\n=====\n\n'));
    console.log('Wrote grading_packet.md'); return;
  }
  const Anthropic = req('@anthropic-ai/sdk');
  const client = new (Anthropic.default || Anthropic)();
  const grades = [];
  for (const t of transcripts) {
    const r = await client.messages.create({
      model: MODEL, max_tokens: 4000,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: prompt(t) }],
    });
    if (r.stop_reason === 'refusal') { console.log(t.id, 'declined'); continue; }
    const text = r.content.filter(b => b.type === 'text').map(b => b.text).join('');
    const g = JSON.parse(text); g.id = t.id; g.graded_by = MODEL;
    grades.push(g);
    console.log(t.id, g.useful ? 'useful' : 'NOT useful', g.would_use_again);
  }
  fs.writeFileSync(path.join(dir, 'grades.json'), JSON.stringify(grades, null, 1));
})();
