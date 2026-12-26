import { h } from '../dom.js';
import { courseStates, groupSections, nextStep, sectionFlags, toggleTask, drawExam, drawBankExam, passCount, recordExam, practicalScore, duration, EXAM_SIZE, NO_LICENCE } from '../courses.js';
import { renderSection } from './course-section.js';
import { runQuiz } from './quiz.js';
import { renderPractical } from './practical.js';
import { loadCourse, stepRow, lessonBar, trackBar } from './steps.js';
import { courseVideos } from './watch.js';

const STATE_LABEL = { done: 'Exam passed', current: 'Current', next: 'Next', later: 'Later', coming: 'Coming soon' };
const PILL = { done: 'done', current: 'next', next: 'next', later: '', coming: '' };
const back = h.bind(null, 'a', { class: 'small', href: '#/courses' }, '‹ All courses');
let finished = null;   // the last exam result, so it is still there after going to reread a section
const external = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);

export async function render(ctx, el, id, sub, task) {
  const catalog = await ctx.load('content/courses/catalog.json');
  if (!id) { finished = null; return map(ctx, el, catalog); }
  const course = catalog.courses.find((c) => c.id === id);
  if (!course) return el.append(back(), h('div', { class: 'card empty' }, 'Course not found.'));
  if (course.state !== 'ready') return el.append(back(), h('h1', {}, course.title), h('div', { class: 'card empty' }, 'This course is coming soon.'), h('p', { class: 'muted' }, course.summary));
  const index = await ctx.load(`content/courses/${id}/index.json`);
  const files = () => ctx.load(`content/courses/${id}/exam.json`);
  if (sub === 'exam') return exam(ctx, el, course, index, await files());
  if (sub === 'practical') return renderPractical(ctx, el, course, (await files()).practical);
  if (sub === 'task') return taskPage(ctx, el, course, index, task);
  if (sub) return renderSection(ctx, el, course, index, sub);
  finished = null;
  return coursePage(ctx, el, course, index, await files(), (await courseVideos(ctx)).find((c) => c.id === id));
}

async function map(ctx, el, catalog) {
  const states = courseStates(catalog, ctx.state);
  const ready = catalog.courses.filter((c) => c.state === 'ready');
  const data = Object.fromEntries(await Promise.all(ready.map(async (c) => [c.id, await loadCourse(ctx, c.id)])));
  el.append(h('h1', {}, 'Courses'), h('p', { class: 'muted' }, 'Six steps from the basics to a capstone, built on the Dataminded Academy repositories. In each course: read the lessons, do the labs, pass the exam, build the practical.'),
    trackBar(ready, states), h('p', { class: 'small muted' }, `${ready.filter((c) => states[c.id] === 'done').length} of ${ready.length} exams passed`));
  el.append(h('div', { class: 'stack' }, catalog.courses.map((c, n) => {
    const st = states[c.id], open = data[c.id];
    const body = [h('div', { class: 'row' }, h('span', { class: `num ${st}` }, st === 'done' ? '✓' : n + 1), h('strong', { class: 'grow' }, c.title), st === 'later' ? null : h('span', { class: `pill ${PILL[st]}` }, STATE_LABEL[st])),
      h('div', { class: 'small muted', style: 'margin:6px 0 0' }, c.summary), open ? stepRow(ctx, c, open) : null];
    return open ? h('a', { class: 'card link', href: `#/courses/${c.id}` }, body) : h('div', { class: 'card', style: 'opacity:.7' }, body);
  })), h('a', { class: 'btn wide', style: 'margin-top:12px', href: '#/proof' }, 'Proof of work'));
}

function attribution(course) {
  const version = `, version ${course.commit.slice(0, 7)} of ${course.date.slice(0, 10)}.`;
  const source = [' Source: ', external(`https://github.com/${course.repo}`, course.repo), version];
  return h('p', { class: 'small muted' }, course.license === null ? [`Course by Dataminded Academy. ${NO_LICENCE}`, source] : [`Course material by Dataminded Academy, ${course.license} licence.`, source]);
}

function coursePage(ctx, el, course, index, files, extra) {
  const { bank, practical } = files, step = nextStep(ctx.state, course, index, files);
  el.append(back(), h('h1', {}, course.title), h('p', { class: 'muted' }, course.summary),
    h('div', { class: 'card hero' }, stepRow(ctx, course, { index, files }), lessonBar(ctx, course, index),
      step ? [h('p', { class: 'next' }, step.text), h('a', { class: 'btn primary wide', href: step.href }, step.button)] : h('p', { class: 'next' }, 'Course complete. Add your project to the ', h('a', { href: '#/proof' }, 'proof page'), '.')),
    h('h2', {}, 'Lessons'), groupSections(index.sections).map((g) => h('div', { class: 'card rows' }, g.name ? h('p', { class: 'label' }, g.name) : null, g.items.map((s) => lessonRow(ctx, course, s)))),
    extra ? h('a', { class: 'card link', href: `#/watch/${course.id}` }, h('div', { class: 'row' }, h('div', { class: 'grow' }, h('strong', {}, 'Videos'), h('div', { class: 'small muted' }, `${extra.videos.length} to go with this course, optional`)), h('span', { class: 'chev', 'aria-hidden': 'true' }, '›'))) : null,
    h('h2', {}, 'Labs'), h('p', { class: 'small muted' }, 'Hands-on exercises: do these at your laptop.'),
    h('div', { class: 'card rows' }, index.tasks.map((t) => {
      const on = !!ctx.state.courses.tasks[`${course.id}/${t.id}`];
      return h('div', { class: `row task${on ? ' done' : ''}` }, h('button', { type: 'button', class: 'check', role: 'checkbox', 'aria-checked': String(on), 'aria-label': `Done: ${t.title}`, onClick: () => { ctx.update((st) => toggleTask(st, course.id, t.id)); ctx.rerender(); } }, on ? '✓' : ''),
        h('a', { class: 'grow txt plain', href: `#/courses/${course.id}/task/${t.id}` }, t.title), h('span', { class: 'chev', 'aria-hidden': 'true' }, '›'));
    })),
    h('h2', {}, 'Exam'), examCard(ctx, course, bank),
    practical ? [h('h2', {}, 'Practical exam'), practicalCard(ctx, course, practical)] : null,
    h('div', { style: 'margin-top:20px' }, attribution(course)));
}

function lessonRow(ctx, course, s) {
  const f = sectionFlags(ctx.state, course.id, s), chk = ctx.state.courses.checks[`${course.id}/${s.id}`];
  const note = `${s.minutes} min${chk ? ` · check ${chk.score}/${chk.total}` : ''}${s.hasNote ? '' : course.license === null ? ' · no note yet' : ' · source only'}`;
  return h('a', { class: 'lesson', href: `#/courses/${course.id}/${s.id}` }, h('span', { class: `num ${f.read ? 'done' : ''}`, 'aria-label': f.read ? `Lesson ${s.n}, read` : `Lesson ${s.n}` }, f.read ? '✓' : s.n),
    h('span', { class: 'grow' }, h('div', {}, s.short), h('div', { class: 'small muted' }, note)),
    f.changedSinceRead ? h('span', { class: 'pill next' }, 'Changed') : f.noteStale ? h('span', { class: 'pill next' }, 'Note old') : h('span', { class: 'chev', 'aria-hidden': 'true' }, '›'));
}

const quizCount = (course) => course.quizQuestions ?? 0;

function examCard(ctx, course, bank) {
  const record = ctx.state.courses.exams[course.id];
  const result = bank?.length ? record?.bank : record;
  const size = Math.min(EXAM_SIZE, bank?.length || quizCount(course));
  if (!size) return h('div', { class: 'card' }, h('p', { class: 'small muted', style: 'margin:0' }, 'The exam opens when the lessons have study notes.'));
  const about = bank?.length
    ? `${size} questions from a separate exam bank that the lessons do not show, spread over the lessons. Pass mark ${passCount(size)}.`
    : `${size} questions drawn from every lesson of this course. Pass mark ${passCount(size)}.`;
  return h('div', { class: 'card' }, h('p', { style: 'margin-top:0' }, about),
    result ? h('p', { class: 'small muted' }, `Best result: ${result.best} of ${result.total}${result.passed ? ', passed' : ''}.`) : null,
    bank?.length && !result && record?.passed ? h('p', { class: 'small muted' }, 'You passed the older exam made of lesson quizzes. The proof page needs a pass of this one.') : null,
    h('a', { class: 'btn wide', href: `#/courses/${course.id}/exam` }, result ? 'Take the exam again' : 'Take the exam'));
}

function practicalCard(ctx, course, practical) {
  const score = practicalScore(practical, ctx.state, course.id);
  return h('div', { class: 'card' }, h('div', { class: 'row' }, h('strong', { class: 'grow' }, practical.title), score.passed ? h('span', { class: 'pill done' }, 'Passed') : null),
    h('p', { class: 'small muted' }, `About ${duration(practical.minutes)} · ${score.points} of 100 points, pass at ${practical.pass} · self-assessed`),
    h('a', { class: 'btn wide', href: `#/courses/${course.id}/practical` }, 'Open the practical'));
}

async function exam(ctx, el, course, index, { bank }) {
  const fromBank = Boolean(bank?.length);
  if (finished?.id !== course.id) finished = null;
  el.append(h('a', { class: 'small', href: `#/courses/${course.id}` }, `‹ ${course.title}`), h('h1', {}, 'Exam'));
  let questions = finished?.questions;
  if (!questions && fromBank) questions = drawBankExam(bank, EXAM_SIZE, Math.random);
  else if (!questions) {
    const pages = await Promise.all(index.sections.map((s) => ctx.load(`content/courses/${course.id}/s/${s.id}.json`)));
    questions = drawExam(pages.flatMap((p) => p.quiz), EXAM_SIZE, Math.random);
  }
  if (!questions.length) return el.append(h('div', { class: 'card empty' }, 'There are no quiz questions yet.'));
  const titles = Object.fromEntries(index.sections.map((s) => [s.id, s.title]));
  const box = h('div', { class: 'card' });
  el.append(box);
  runQuiz(ctx, box, {
    title: 'Exam', questions, passCount: passCount(questions.length), answers: finished?.answers,
    review: fromBank ? (q) => [h('div', { class: 'why small' }, h('strong', {}, 'Why: '), h('span', { html: q.why })),
      h('a', { class: 'small reread', href: `#/courses/${course.id}/${q.section}` }, `Reread: ${titles[q.section] ?? q.section}`)] : undefined,
    onResult: (r, answers) => { finished = { id: course.id, questions, answers }; ctx.update((st) => recordExam(st, course.id, { ...r, bank: fromBank })); window.scrollTo(0, 0); },
    onDone: () => { finished = null; location.hash = `#/courses/${course.id}`; },
  });
}

async function taskPage(ctx, el, course, index, taskId) {
  const meta = index.tasks.find((t) => t.id === taskId);
  if (!meta) return el.append(h('a', { class: 'small', href: `#/courses/${course.id}` }, `‹ ${course.title}`), h('div', { class: 'card empty' }, 'Exercise not found.'));
  const page = await ctx.load(`content/courses/${course.id}/t/${taskId}.json`);
  const on = !!ctx.state.courses.tasks[`${course.id}/${taskId}`];
  const { guide } = page;
  el.append(h('a', { class: 'small', href: `#/courses/${course.id}` }, `‹ ${course.title}`), h('h1', {}, page.title), h('p', { class: 'small muted' }, 'A hands-on exercise: do it at your laptop. ', external(page.url, 'Open it on GitHub')),
    guide ? [h('div', { class: 'note' }, h('strong', {}, 'Our guide'), h('div', {}, `About ${duration(guide.minutes)}. You need: ${guide.needs}`)), h('article', { class: 'read', html: guide.html })] : null,
    course.license === null
      ? h('div', { class: 'card small', style: 'margin-top:18px' }, h('p', { style: 'margin:0 0 6px' }, `Exercise by Dataminded Academy. ${NO_LICENCE}`), external(page.url, 'Read the original exercise'))
      : [guide ? h('h2', { class: 'original' }, 'Original text from the repository') : null, h('article', { class: 'read', html: page.html }),
        h('p', { class: 'small muted' }, `Exercise text by Dataminded Academy, ${course.license} licence.`)],
    h('button', { type: 'button', class: `btn ${on ? '' : 'primary'} wide`, style: 'margin-top:14px', onClick: () => { ctx.update((st) => toggleTask(st, course.id, taskId)); ctx.rerender(); } }, on ? 'Done. Tap to undo' : 'Mark as done'));
}
