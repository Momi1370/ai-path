// The printable A4 workbook of a course, as one HTML page. Takes the built course files (their HTML is
// already sanitised). It never gets the exam bank, so it cannot print it.
import { duration } from '../../js/courses.js';

const escapeHtml = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const letter = (k) => String.fromCharCode(97 + k);

const STYLE = `
@page { size: A4; margin: 13mm 16mm 15mm; }
:root { --ink: #151b26; --muted: #5b6577; --line: #d9dde6; --accent: #b45309; --code: #f1f3f7; }
* { box-sizing: border-box; }
body { margin: 0; color: var(--ink); font: 9.8pt/1.4 ui-serif, "Iowan Old Style", Georgia, "Times New Roman", serif; overflow-wrap: anywhere; }
h1, h2, h3, h4, .kicker, .meta, .toc { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
h1 { font-size: 30pt; line-height: 1.1; letter-spacing: -.02em; margin: 0 0 8pt; }
h2 { font-size: 15pt; line-height: 1.2; margin: 0 0 7pt; border-bottom: 2pt solid var(--accent); padding-bottom: 4pt; }
h3 { font-size: 11pt; margin: 9pt 0 3pt; }
h4 { font-size: 10pt; margin: 6pt 0 2pt; }
h2, h3, h4 { break-after: avoid; }
p { margin: 0 0 5pt; }
a { color: var(--accent); text-decoration: none; }
.page { break-before: page; }
.kicker { font-size: 8.5pt; letter-spacing: .12em; text-transform: uppercase; color: var(--accent); margin: 0 0 6pt; }
.cover { height: 262mm; display: flex; flex-direction: column; }
.cover .title { margin-top: 60mm; }
.cover .summary { font-size: 13pt; max-width: 130mm; }
.cover .meta { margin-top: auto; font-size: 9pt; color: var(--muted); border-top: 1px solid var(--line); padding-top: 8pt; }
.toc { list-style: none; padding: 0; margin: 0; font-size: 10.5pt; }
.toc li { padding: 4pt 0; border-bottom: 1px solid var(--line); }
.toc li.part { border: 0; font-weight: 700; padding-top: 12pt; }
.toc a { color: inherit; }
pre { background: var(--code); border-radius: 5pt; padding: 6pt 9pt; font: 7.8pt/1.35 ui-monospace, Menlo, Consolas, monospace; margin: 5pt 0; white-space: pre-wrap; break-inside: avoid; }
code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: .88em; background: var(--code); padding: 0 2pt; border-radius: 2pt; }
pre code { background: none; padding: 0; font-size: 1em; }
table { border-collapse: collapse; width: 100%; font-size: 9pt; margin: 6pt 0; }
th, td { border: 1px solid var(--line); padding: 3pt 6pt; text-align: left; vertical-align: top; }
.example { border-left: 3pt solid var(--accent); padding-left: 10pt; margin: 8pt 0; }
.example h4 { margin-top: 0; }
.question { break-inside: avoid; margin: 0 0 5pt; }
.question ul { list-style: none; padding: 0 0 0 14pt; margin: 1pt 0; }
.rubric { list-style: none; padding: 0; }
.rubric li { display: flex; gap: 8pt; padding: 6pt 0; border-bottom: 1px solid var(--line); break-inside: avoid; }
.rubric .box { width: 10pt; height: 10pt; border: 1pt solid var(--ink); border-radius: 2pt; flex: none; margin-top: 3pt; }
.rubric .text { flex: 1; }
.answers.page { columns: 2; column-gap: 8mm; }
.answers h2 { column-span: all; }
.answers h3 { margin-top: 0; }
.answers .set { break-inside: avoid; margin-bottom: 7pt; }
.answers p { margin: 0 0 2pt; }
`;

const question = (q, n) => `<div class="question"><div>${n}. ${q.q}</div><ul>${q.options.map((o, k) => `<li>${letter(k)}) ${o}</li>`).join('')}</ul></div>`;

// course: its catalog entry; sections: section pages; tasks: task pages; practical: from exam.json, or null
export function workbookHtml({ course, sections, tasks, practical }) {
  const guides = tasks.filter((t) => t.guide);
  const licence = course.license === null
    ? 'The source repository has no licence, so nothing is copied from it. The lessons and guides are original writing.'
    : `The source course is published by Dataminded under the ${escapeHtml(course.license)} licence. The lessons and guides are written for self-study from that material.`;
  const toc = (id, text) => `<li><a href="#${id}">${text}</a></li>`;
  const contents = [
    '<li class="part">Lessons</li>', ...sections.map((s, i) => toc(`s${i}`, `${i + 1}. ${escapeHtml(s.title)}`)),
    guides.length ? '<li class="part">Lab guides</li>' : '', ...guides.map((t, i) => toc(`g${i}`, escapeHtml(t.title))),
    practical ? `<li class="part">Practical exam</li>${toc('practical', escapeHtml(practical.title))}` : '',
    '<li class="part">Check yourself</li>', toc('answers', 'Quiz answers'),
  ].join('');

  const lessons = sections.map((s, i) => `<section class="page" id="s${i}">
<p class="kicker">Lesson ${i + 1} of ${sections.length}</p><h2>${escapeHtml(s.title)}</h2>
${s.lessonHtml || '<p>There is no study note for this section yet.</p>'}
${s.exampleHtml ? `<div class="example"><h4>Example</h4>${s.exampleHtml}</div>` : ''}
${s.quiz.length ? `<h3>Quiz</h3>${s.quiz.map((q, k) => question(q, k + 1)).join('')}` : ''}
</section>`);

  const labs = guides.map((t, i) => `<section class="page" id="g${i}">
<p class="kicker">Lab guide ${i + 1} of ${guides.length}</p><h2>${escapeHtml(t.title)}</h2>
<p><em>About ${duration(t.guide.minutes)}. You need: ${escapeHtml(t.guide.needs)}. <a href="${escapeHtml(t.url)}">The exercise in the repository</a></em></p>
${t.guide.html.replace(/<h2>/g, '<h3>').replace(/<\/h2>/g, '</h3>')}
</section>`);

  const exam = practical ? `<section class="page" id="practical">
<p class="kicker">Practical exam · about ${duration(practical.minutes)} · pass at ${practical.pass} of 100 · self-assessed</p><h2>${escapeHtml(practical.title)}</h2>
<h3>Brief</h3>${practical.brief}
<h3>Hand in</h3>${practical.handIn}
<h3>Rubric</h3><ul class="rubric">${practical.rubric.map((r) => `<li><span class="box"></span><span class="text">${r.text}</span><strong>${r.points}</strong></li>`).join('')}</ul>
<p><strong>Total: ______ of 100</strong></p>
</section>` : '';

  const answers = sections.map((s, i) => (s.quiz.length ? `<div class="set"><h3>${i + 1}. ${escapeHtml(s.title)}</h3>${s.quiz.map((q, k) => `<p class="correct">${k + 1}. ${letter(q.answer)}) ${q.options[q.answer]}</p>`).join('')}</div>` : '')).join('');

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${escapeHtml(course.title)}: workbook</title><style>${STYLE}</style></head>
<body>
<div class="cover">
<div class="title"><p class="kicker">Self-study workbook</p><h1>${escapeHtml(course.title)}</h1><p class="summary">${escapeHtml(course.summary)}</p></div>
<div class="meta">
<p>Based on the course materials of Dataminded Academy: <a href="https://github.com/${escapeHtml(course.repo)}">github.com/${escapeHtml(course.repo)}</a>, commit ${escapeHtml(course.commit.slice(0, 7))} of ${escapeHtml(course.date.slice(0, 10))}.</p>
<p>${licence} Not affiliated with or certified by Dataminded.</p>
</div>
</div>
<section class="page"><h2>Contents</h2><ul class="toc">${contents}</ul></section>
${lessons.join('\n')}
${labs.join('\n')}
${exam}
<section class="page answers" id="answers"><h2>Quiz answers</h2>${answers}</section>
</body>
</html>
`;
}
