// The exam files of a course: exam/bank.md (questions the lessons never show) and exam/practical.md.
import { frontMatter, isFence, parts, unix } from './md.mjs';

export const BANK_MIN = 30;
export const BANK_PER_SECTION = 2;
export const BANK_OPTIONS = 4;

// The exam shuffles the options, so text that points at them by letter or position would point at the wrong one.
// Code is left out first: f(a) is not a reference.
const prose = (text) => text.replace(/<pre>[\s\S]*?<\/pre>|<code>[\s\S]*?<\/code>|```[\s\S]*?```|`[^`]*`/g, ' ').replace(/<[^>]+>/g, '').trim();
const POINTERS = [
  /\b[Oo]ptions? \(?(?:[b-dB-D]\b|A\b|a(?=\)| and\b| or\b|,))/, /\b(?:[Aa]nswers?|[Cc]hoices?) \(?(?:[b-dA-D]\b|a\))/,
  /\b(?:first|second|third|fourth|last|former|latter|top|bottom|previous|next)(?: (?:two|three))? (?:options?|choices?)\b/i,
  /(?<![\w(])\([a-d]\)/, /(?:^|[.;:!?] )\(?[b-d]\)? (?:is|would|looks|sounds)\b/i,
];
// "None of them" stays true in any order, so it is allowed; "of the above" and letters do not.
const COMBINERS = [
  /\b(?:all|none|both|neither|either|any) of (?:the )?(?:above|below|(?:other )?(?:options|answers))\b/i,
  /\b(?:both|either|neither) \(?[a-d]\)? (?:and|or|nor) \(?[a-d]\b/i, /^(?:only )?\(?[a-d]\)? (?:and|or) \(?[a-d]\)?(?: only)?[.]?$/i,
];
export const refersToOptions = (text) => POINTERS.some((re) => re.test(prose(text)));
export const combinesOptions = (text) => COMBINERS.some((re) => re.test(prose(text))) || refersToOptions(text);

// lines of one question -> { q, section, options, answer, why }. Wrapped lines join the field above them.
function bankQuestion(lines) {
  const fields = { q: [lines[0].replace(/^\d+\.\s+/, '')], section: '', options: [], letters: [], answer: '', why: [] };
  let into = fields.q, fence = false;
  for (const line of lines.slice(1)) {
    if (isFence(line)) fence = !fence;
    if (fence || isFence(line)) { into?.push(line); continue; }
    let m;
    if ((m = /^\s*Section:\s*(\S+)\s*$/.exec(line))) { fields.section = m[1]; into = null; }
    else if ((m = /^\s*-\s+([a-z])\)\s+(.+)$/.exec(line))) { fields.letters.push(m[1]); fields.options.push(into = [m[2]]); }
    else if ((m = /^\s*Answer:\s*([a-z])\s*$/.exec(line))) { fields.answer = m[1]; into = null; }
    else if ((m = /^\s*Why:\s*(.*)$/.exec(line))) { fields.why = into = [m[1]]; }
    else if (!line.trim() || /^#/.test(line)) { if (into === fields.q) into.push(''); else into = null; }
    else into?.push(line);
  }
  return { q: join(fields.q), section: fields.section, options: fields.options.map(join), answer: fields.letters.indexOf(fields.answer), why: join(fields.why) };
}

// A field with a code block keeps its lines (without the indent); any other field becomes one line.
function join(lines) {
  if (!lines.some(isFence)) return lines.map((l) => l.trim()).filter(Boolean).join(' ');
  const [first, ...rest] = lines;
  const indent = Math.min(...rest.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length));
  return [first.trim(), ...rest.map((l) => l.slice(indent))].join('\n').trim();
}

export function parseBank(text) {
  const blocks = [];
  let fence = false;
  for (const line of unix(text).split('\n')) {
    if (isFence(line)) fence = !fence;
    if (!fence && /^\d+\.\s+\S/.test(line)) blocks.push([line]);
    else blocks.at(-1)?.push(line);
  }
  return blocks.map(bankQuestion);
}

// Works on parsed questions and on the built ones (which hold HTML in the same fields).
export function bankProblems(bank, sectionIds) {
  const p = [];
  if (bank.length < BANK_MIN) p.push(`exam bank has ${bank.length} questions (needs at least ${BANK_MIN})`);
  for (const id of sectionIds) {
    const n = bank.filter((q) => q.section === id).length;
    if (n < BANK_PER_SECTION) p.push(`exam bank has ${n} questions for section ${id} (needs at least ${BANK_PER_SECTION})`);
  }
  const seen = new Map();
  bank.forEach((q, i) => {
    const name = `bank question ${i + 1}`;
    if (q.options.length !== BANK_OPTIONS) p.push(`${name}: ${q.options.length} options (needs ${BANK_OPTIONS})`);
    if (!(q.answer >= 0 && q.answer < q.options.length)) p.push(`${name}: the answer is not one of the options`);
    if (!q.why) p.push(`${name}: no Why`);
    else if (refersToOptions(q.why)) p.push(`${name}: the Why points at an option by letter or position (options are shuffled)`);
    if (q.options.some(combinesOptions)) p.push(`${name}: an option points at other options (options are shuffled)`);
    if (!sectionIds.includes(q.section)) p.push(`${name}: section ${q.section || '(none)'} is not in this course`);
    if (seen.has(q.q)) p.push(`${name}: same text as question ${seen.get(q.q)}`);
    seen.set(q.q, i + 1);
  });
  return p;
}

export function parsePractical(text) {
  const { meta, body } = frontMatter(text);
  const part = parts(body);
  const rubric = [], stray = [];
  let open = false;
  for (const line of (part.Rubric ?? '').split('\n')) {
    const m = /^-\s+\[(\d+)\]\s+(.+)$/.exec(line);
    if (m) { rubric.push({ points: Number(m[1]), text: m[2].trim() }); open = true; }
    else if (!line.trim()) open = false;
    else if (open && /^\s+[^\s-]/.test(line)) rubric.at(-1).text += ` ${line.trim()}`;
    else { stray.push(`rubric line without points: ${line.trim()}`); open = false; }
  }
  return { title: meta.title ?? '', minutes: Number(meta.minutes) || 0, pass: Number(meta.pass) || 0, cvLine: meta.cv_line ?? '', brief: part.Brief ?? '', handIn: part['Hand in'] ?? '', rubric, stray };
}

export function practicalProblems(x) {
  const p = [];
  if (!x.title) p.push('practical: no title');
  if (!(x.minutes > 0)) p.push('practical: no minutes');
  if (!(x.pass >= 1 && x.pass <= 100)) p.push('practical: pass must be a number from 1 to 100');
  if (!x.cvLine) p.push('practical: no cv_line');
  else if (!x.cvLine.includes('{result}')) p.push('practical: cv_line has no {result}');
  if (!x.brief) p.push('practical: no ## Brief');
  if (!x.handIn) p.push('practical: no ## Hand in');
  const total = x.rubric.reduce((sum, r) => sum + r.points, 0);
  if (total !== 100) p.push(`practical: rubric adds up to ${total} (needs 100)`);
  if (new Set(x.rubric.map((r) => r.text)).size !== x.rubric.length) p.push('practical: the same rubric line appears twice');
  return p;
}
