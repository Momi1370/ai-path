// The proof of work, with no DOM: what a course entry still lacks, and the page you can download and host.
import { practicalScore, examPassed } from './courses.js';

export const STATEMENT = "Self-study based on Dataminded Academy's public course materials. Exam and practical are self-assessed. Not affiliated with or certified by Dataminded.";

// A full web address someone else can open, or ''. No passwords in the address: the page is public.
export function checkLink(text) {
  const raw = String(text ?? '').trim();
  if (!/^https?:\/\/\S+$/i.test(raw)) return '';
  try {
    const url = new URL(raw);
    return url.hostname.includes('.') && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export const cvLine = (template, result, edited = '') => (edited.trim() || template).replaceAll('{result}', () => result.trim() || '{result}');

// exam: the course's exam.json ({ bank, practical })
export function proofEntry(course, { bank, practical }, state) {
  const saved = state.proof.entries[course.id] ?? { link: '', result: '', cv: '' };
  const hasBank = Boolean(bank?.length);
  const passed = examPassed(state, course.id, hasBank);
  const record = hasBank ? state.courses.exams[course.id]?.bank : state.courses.exams[course.id];
  const score = practical ? practicalScore(practical, state, course.id) : null;
  const link = checkLink(saved.link), result = saved.result.trim();
  const missing = [];
  const need = (what, text) => missing.push({ what, text });
  if (!passed) need('exam', 'Exam not passed yet');
  if (!practical) need('practical', 'This course has no practical exam yet');
  else {
    if (!score.passed) need('practical', `Practical not passed yet (${score.points} points, pass at ${practical.pass})`);
    if (!link) need('link', saved.link.trim() ? 'The project link is not a full http or https address' : 'No project link yet');
    if (!result) need('result', 'No measured result yet');
  }
  return {
    id: course.id, title: course.title, link, result,
    cv: practical ? cvLine(practical.cvLine, saved.result, saved.cv) : '',
    exam: passed ? { best: record.best, total: record.total } : null,
    practical: practical ? { title: practical.title, points: score.points } : null,
    missing, complete: missing.length === 0,
  };
}

const escapeHtml = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const STYLE = `
:root { --bg: #eef0f4; --card: #fff; --ink: #151b26; --muted: #5b6577; --line: #d9dde6; --accent: #b45309; }
@media (prefers-color-scheme: dark) { :root { --bg: #0f131a; --card: #171d28; --ink: #e8ebf2; --muted: #9aa4b5; --line: #29313f; --accent: #f5a524; } }
* { box-sizing: border-box; }
body { margin: 0; padding: 32px 16px; background: var(--bg); color: var(--ink); font: 16px/1.55 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; overflow-wrap: anywhere; }
main { max-width: 680px; margin: 0 auto; }
header { border-bottom: 3px solid var(--accent); padding-bottom: 16px; margin-bottom: 24px; }
h1 { font-size: 2rem; line-height: 1.15; margin: 0; letter-spacing: -.02em; }
.who { font-size: 1.25rem; margin: 6px 0 0; }
.date { color: var(--muted); font-size: .85rem; margin: 6px 0 0; }
section { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 20px 22px; margin-bottom: 16px; break-inside: avoid; }
h2 { font-size: .8rem; letter-spacing: .08em; text-transform: uppercase; color: var(--accent); margin: 0 0 8px; }
.cv { font: 1.2rem/1.45 ui-serif, Georgia, "Times New Roman", serif; margin: 0 0 16px; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 6px 18px; margin: 0; border-top: 1px solid var(--line); padding-top: 14px; font-size: .92rem; }
dt { color: var(--muted); }
dd { margin: 0; }
a { color: var(--accent); }
footer { color: var(--muted); font-size: .85rem; margin-top: 24px; }
@media (max-width: 480px) { dl { grid-template-columns: 1fr; gap: 0; } dt { margin-top: 8px; } }
`;

const entryHtml = (e) => `<section>
<h2>${escapeHtml(e.title)}</h2>
<p class="cv">${escapeHtml(e.cv)}</p>
<dl>
<dt>Measured result</dt><dd>${escapeHtml(e.result)}</dd>
<dt>Project</dt><dd><a href="${escapeHtml(e.link)}" rel="noopener noreferrer">${escapeHtml(e.link)}</a></dd>
<dt>Practical exam</dt><dd>${escapeHtml(e.practical.title)}: ${escapeHtml(e.practical.points)} of 100 points (self-assessed)</dd>
<dt>Written exam</dt><dd>${escapeHtml(e.exam.best)} of ${escapeHtml(e.exam.total)} (self-assessed)</dd>
</dl>
</section>`;

export function proofHtml(entries, { name = '', date }) {
  const who = name.trim();
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Project proof${who ? `: ${escapeHtml(who)}` : ''}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<header>
<h1>Project proof</h1>
${who ? `<p class="who">${escapeHtml(who)}</p>\n` : ''}<p class="date">AI engineering projects · ${escapeHtml(date)}</p>
</header>
${entries.filter((e) => e.complete).map(entryHtml).join('\n')}
<footer>${STATEMENT}</footer>
</main>
</body>
</html>
`;
}
