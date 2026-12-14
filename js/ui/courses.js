import { h } from '../dom.js';
import { courseStates, courseProgress, nextSection, sectionFlags, toggleTask, drawExam, passCount, recordExam, EXAM_SIZE } from '../courses.js';
import { renderSection } from './course-section.js';
import { runQuiz } from './quiz.js';

const STATE_LABEL = { done: 'Done', current: 'Current', next: 'Next', later: 'Later', coming: 'Coming soon' };
const PILL = { done: 'done', current: 'next', next: 'next', later: '', coming: '' };
const back = h.bind(null, 'a', { class: 'small', href: '#/courses' }, '‹ All courses');

export async function render(ctx, el, id, sub, task) {
  const catalog = await ctx.load('content/courses/catalog.json');
  if (!id) return map(ctx, el, catalog);
  const course = catalog.courses.find((c) => c.id === id);
  if (!course) return el.append(back(), h('div', { class: 'card empty' }, 'Course not found.'));
  if (course.state !== 'ready') return el.append(back(), h('h1', {}, course.title), h('div', { class: 'card empty' }, 'This course is coming soon.'), h('p', { class: 'muted' }, course.summary));
  const index = await ctx.load(`content/courses/${id}/index.json`);
  if (sub === 'exam') return exam(ctx, el, course, index);
  if (sub === 'task') return taskPage(ctx, el, course, index, task);
  if (sub) return renderSection(ctx, el, course, index, sub);
  return coursePage(ctx, el, course, index);
}

async function map(ctx, el, catalog) {
  const states = courseStates(catalog, ctx.state);
  const indexes = Object.fromEntries(await Promise.all(catalog.courses.filter((c) => c.state === 'ready').map(async (c) => [c.id, await ctx.load(`content/courses/${c.id}/index.json`)])));
  el.append(h('h1', {}, 'Courses'), h('p', { class: 'muted' }, 'In this order, from mid level to advanced. Each course comes from a Dataminded Academy repository.'));
  const list = h('div', { class: 'stack', style: 'margin-top:12px' });
  catalog.courses.forEach((c, n) => {
    const st = states[c.id], ready = c.state === 'ready';
    const p = ready ? courseProgress(ctx.state, c.id, indexes[c.id]) : null;
    const exam = ctx.state.courses.exams[c.id];
    const body = [h('div', { class: 'row' }, h('span', { class: 'vnum' }, n + 1), h('strong', { class: 'grow' }, c.title), h('span', { class: `pill ${PILL[st]}` }, STATE_LABEL[st])),
      h('div', { class: 'small muted', style: 'margin-top:4px' }, c.summary),
      ready ? h('div', { class: 'small muted', style: 'margin-top:6px' }, `${p.read} of ${p.total} sections read · ${p.tasksDone} of ${p.tasksTotal} tasks · ${exam ? `exam ${exam.best}/${exam.total}${exam.passed ? ' passed' : ''}` : 'exam not taken'}`) : null];
    list.append(ready ? h('a', { class: 'card', href: `#/courses/${c.id}`, style: 'text-decoration:none;color:inherit' }, body) : h('div', { class: 'card', style: 'opacity:.7' }, body));
  });
  el.append(list);
}

function coursePage(ctx, el, course, index) {
  const p = courseProgress(ctx.state, course.id, index);
  const upNext = nextSection(course.id, index, ctx.state);
  const exam = ctx.state.courses.exams[course.id];
  el.append(back(), h('h1', {}, course.title), h('p', { class: 'muted' }, course.summary),
    h('p', { class: 'small muted' }, 'Course material by Dataminded Academy, MIT licence. Source: ', h('a', { href: `https://github.com/${course.repo}`, target: '_blank', rel: 'noopener' }, course.repo), `, version ${course.commit.slice(0, 7)} of ${course.date.slice(0, 10)}.`),
    h('div', { class: 'card' }, h('div', { class: 'row' }, h('strong', { class: 'grow' }, `${p.read} of ${p.total} sections read`), h('span', { class: 'small muted' }, `${Math.round((100 * p.read) / Math.max(1, p.total))}%`)),
      h('div', { class: 'bar', style: 'margin-top:8px' }, h('i', { style: `width:${(100 * p.read) / Math.max(1, p.total)}%;background:var(--accent)` })),
      upNext ? h('a', { class: 'btn primary wide', style: 'margin-top:10px', href: `#/courses/${course.id}/${upNext}` }, p.read ? 'Continue' : 'Start') : null),
    h('h2', {}, 'Sections'), h('div', { class: 'stack' }, index.sections.map((s, n) => {
      const f = sectionFlags(ctx.state, course.id, s), chk = ctx.state.courses.checks[`${course.id}/${s.id}`];
      return h('a', { class: 'vrow', href: `#/courses/${course.id}/${s.id}`, style: 'text-decoration:none;color:inherit' }, h('span', { class: 'vnum' }, n + 1),
        h('span', { class: 'grow', style: 'min-width:0' }, h('div', {}, s.title), h('div', { class: 'small muted' }, `${s.minutes} min${chk ? ` · check ${chk.score}/${chk.total}` : ''}${s.hasNote ? '' : ' · source only'}`)),
        f.changedSinceRead ? h('span', { class: 'pill next' }, 'Changed') : f.noteStale ? h('span', { class: 'pill next' }, 'Note old') : f.read ? h('span', { class: 'pill done' }, 'Read') : null);
    })),
    h('h2', {}, 'Tasks'), h('p', { class: 'small muted' }, 'Hands-on exercises: do these at your laptop.'),
    h('div', { class: 'card' }, index.tasks.map((t) => {
      const on = !!ctx.state.courses.tasks[`${course.id}/${t.id}`];
      return h('div', { class: `row task${on ? ' done' : ''}` }, h('button', { type: 'button', class: 'check', role: 'checkbox', 'aria-checked': String(on), 'aria-label': `Done: ${t.title}`, onClick: () => { ctx.update((st) => toggleTask(st, course.id, t.id)); ctx.rerender(); } }, on ? '✓' : ''),
        h('a', { class: 'grow txt', href: `#/courses/${course.id}/task/${t.id}` }, t.title), h('span', { class: 'pill' }, 'laptop'));
    })),
    h('h2', {}, 'Exam'), h('div', { class: 'card' },
      quizCount(course)
        ? [h('p', { style: 'margin-top:0' }, `${Math.min(EXAM_SIZE, quizCount(course))} questions drawn from every section of this course. Pass mark ${passCount(Math.min(EXAM_SIZE, quizCount(course)))}.`),
          exam ? h('p', { class: 'small muted' }, `Best result: ${exam.best} of ${exam.total}${exam.passed ? ', passed' : ''}.`) : null,
          h('a', { class: 'btn wide', href: `#/courses/${course.id}/exam` }, exam ? 'Take the exam again' : 'Take the exam')]
        : h('p', { class: 'small muted', style: 'margin:0' }, 'The exam opens when the sections have study notes.')));
}

const quizCount = (course) => course.quizQuestions ?? 0;

async function exam(ctx, el, course, index) {
  const pages = await Promise.all(index.sections.map((s) => ctx.load(`content/courses/${course.id}/s/${s.id}.json`)));
  const pool = pages.flatMap((p) => p.quiz);
  el.append(back(), h('h1', {}, `${course.title}: exam`));
  if (!pool.length) return el.append(h('div', { class: 'card empty' }, 'There are no quiz questions yet.'));
  const questions = drawExam(pool, EXAM_SIZE, Math.random);
  const box = h('div', { class: 'card' });
  el.append(box);
  runQuiz(ctx, box, { title: 'Exam', questions, passCount: passCount(questions.length), onDone: (r) => { ctx.update((st) => recordExam(st, course.id, r)); location.hash = `#/courses/${course.id}`; } });
}

async function taskPage(ctx, el, course, index, taskId) {
  const meta = index.tasks.find((t) => t.id === taskId);
  if (!meta) return el.append(h('a', { class: 'small', href: `#/courses/${course.id}` }, `‹ ${course.title}`), h('div', { class: 'card empty' }, 'Exercise not found.'));
  const page = await ctx.load(`content/courses/${course.id}/t/${taskId}.json`);
  const on = !!ctx.state.courses.tasks[`${course.id}/${taskId}`];
  el.append(h('a', { class: 'small', href: `#/courses/${course.id}` }, `‹ ${course.title}`), h('h1', {}, page.title), h('p', { class: 'small muted' }, 'A hands-on exercise: do it at your laptop. ', h('a', { href: page.url, target: '_blank', rel: 'noopener' }, 'Open it on GitHub')),
    h('article', { class: 'read', html: page.html }),
    h('button', { type: 'button', class: `btn ${on ? '' : 'primary'} wide`, style: 'margin-top:14px', onClick: () => { ctx.update((st) => toggleTask(st, course.id, taskId)); ctx.rerender(); } }, on ? 'Done. Tap to undo' : 'Mark as done'));
}
