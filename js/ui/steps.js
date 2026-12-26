import { h } from '../dom.js';
import { courseSteps, courseProgress } from '../courses.js';

export const loadCourse = async (ctx, id) => {
  const [index, files] = await Promise.all([ctx.load(`content/courses/${id}/index.json`), ctx.load(`content/courses/${id}/exam.json`)]);
  return { index, files };
};

// Lessons 3/10 · Labs 1/5 · Exam · Practical: the same four steps on every screen that shows a course.
export const stepRow = (ctx, course, { index, files }) => h('div', { class: 'steps' }, courseSteps(ctx.state, course, index, files).map((s) =>
  h('div', { class: `step ${s.done ? 'done' : ''}` }, h('span', { class: 'small muted' }, s.label), h('strong', {}, s.done ? '✓' : s.text))));

export function lessonBar(ctx, course, index) {
  const p = courseProgress(ctx.state, course.id, index);
  return h('div', { class: 'bar' }, h('i', { style: `width:${(100 * p.read) / Math.max(1, p.total)}%;background:var(--accent)` }));
}

// One segment per course, so the whole track is visible at a glance.
export function trackBar(courses, states) {
  const done = courses.filter((c) => states[c.id] === 'done').length;
  return h('div', { class: 'track', role: 'img', 'aria-label': `${done} of ${courses.length} exams passed` }, courses.map((c) => h('i', { class: states[c.id] })));
}
