import { h } from '../dom.js';
import { dueIds, newIds } from '../review.js';
import { pickDay, taskIds, isThisWeek } from '../plan.js';
import { sessionRows } from './watch.js';
import { courseStates, currentCourse, nextStep, cardRank } from '../courses.js';
import { loadCourse, stepRow, lessonBar, trackBar } from './steps.js';

let dayIx = null, mlOpen = null;

export async function render(ctx, el) {
  const [week, cards, weeks, vdata, notes, catalog] = await Promise.all([ctx.load('content/week.json'), ctx.load('content/cards.json'), ctx.load('content/weeks.json'), ctx.load('content/videos.json'), ctx.load('content/vnotes.json'), ctx.load('content/courses/catalog.json').catch(() => ({ courses: [] }))]);
  const current = currentCourse(catalog, ctx.state);
  const due = dueIds(ctx.state, cards).length, fresh = newIds(ctx.state, cards, new Date(), '', cardRank(ctx.state, current?.id)).length;
  el.append(h('p', { class: 'label' }, new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })), h('h1', {}, 'Today'));
  el.append(await courseBlock(ctx, catalog, current).catch(() => null));
  el.append(h('a', { class: 'card link', href: '#/review' },
    h('div', { class: 'row' }, h('div', { class: 'grow' }, h('strong', {}, due + fresh ? `${due} due, ${fresh} new cards` : 'No cards due'), h('div', { class: 'small muted' }, 'First from the lessons you have read')), h('span', { class: 'pill next' }, 'Review'))));
  if (week.days.length) el.append(mlWeek(ctx, week, weeks, vdata, notes));
}

// The current course with its next step, then the practicals of courses whose exam is already passed.
async function courseBlock(ctx, catalog, course) {
  const ready = catalog.courses.filter((c) => c.state === 'ready');
  if (!ready.length) return null;
  const states = courseStates(catalog, ctx.state);
  const track = h('a', { class: 'card link', href: '#/courses' },
    h('div', { class: 'row small' }, h('strong', { class: 'grow' }, 'Your track'), h('span', { class: 'muted' }, `${ready.filter((c) => states[c.id] === 'done').length} of ${ready.length} exams passed`)), trackBar(ready, states));
  const open = await Promise.all(ready.filter((c) => states[c.id] === 'done').map(async (c) => ({ c, step: await openStep(ctx, c) })));
  const left = open.filter((x) => x.step).map(({ c, step }) => h('a', { class: 'card link', href: step.href },
    h('div', { class: 'row' }, h('div', { class: 'grow' }, h('strong', {}, c.title), h('div', { class: 'small muted' }, `Still open. ${step.text}`)), h('span', { class: 'pill next' }, 'Open'))));
  if (!course) return [h('div', { class: 'card', style: 'margin-top:10px' }, h('strong', {}, 'You passed every exam'), h('p', { class: 'small muted' }, 'Finish the open practicals and add your projects to the proof page.'), h('a', { class: 'btn primary wide', href: '#/proof' }, 'Proof of work')), left, track];

  const data = await loadCourse(ctx, course.id);
  const step = nextStep(ctx.state, course, data.index, data.files);
  return [h('div', { class: 'card hero' },
    h('p', { class: 'label' }, `Course ${catalog.courses.indexOf(course) + 1} of ${catalog.courses.length}`),
    h('h2', {}, h('a', { href: `#/courses/${course.id}` }, course.title)),
    stepRow(ctx, course, data), lessonBar(ctx, course, data.index),
    step ? [h('p', { class: 'next' }, step.text), h('a', { class: 'btn primary wide', href: step.href }, step.button)] : null,
    step?.kind === 'lab' ? h('a', { class: 'btn wide', style: 'margin-top:8px', href: `#/courses/${course.id}/exam` }, 'No laptop here? Take the exam') : null), left, track];
}

async function openStep(ctx, course) {
  const { index, files } = await loadCourse(ctx, course.id);
  return nextStep(ctx.state, course, index, files);
}

// The machine learning sessions that came before the courses: folded, unless this is their week.
function mlWeek(ctx, week, weeks, vdata, notes) {
  if (dayIx === null || dayIx >= week.days.length) dayIx = pickDay(week.days);
  const ids = taskIds(week);
  const count = h('span', {}), bar = h('i', {});
  const paint = () => {
    const done = ids.filter((id) => ctx.state.tasks[id]).length;
    count.textContent = `${done} of ${ids.length} steps done`;
    bar.setAttribute('style', `width:${(100 * done) / Math.max(1, ids.length)}%;background:var(--accent)`);
  };
  paint();
  const chips = h('div', { class: 'chips', style: 'margin:16px 0 4px' });
  const body = h('div', { class: 'plan' });
  const showDay = () => {
    chips.replaceChildren(...week.days.map((d, i) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(i === dayIx), onClick: () => { dayIx = i; showDay(); } }, d.label)));
    body.innerHTML = week.days[dayIx].html;
    for (const li of body.querySelectorAll('li.task')) {
      const id = li.dataset.task, box = li.querySelector('.check');
      const sync = () => { const on = !!ctx.state.tasks[id]; box.setAttribute('aria-checked', String(on)); box.textContent = on ? '✓' : ''; li.classList.toggle('done', on); };
      sync();
      box.addEventListener('click', () => { ctx.update((st) => { const tasks = { ...st.tasks }; if (tasks[id]) delete tasks[id]; else tasks[id] = true; return { ...st, tasks }; }); sync(); paint(); });
    }
  };
  showDay();
  const session = weeks.sessions.find((x) => x.n === week.n);
  return h('details', { class: 'card ml', open: mlOpen ?? isThisWeek(week.days), onToggle: (e) => { mlOpen = e.target.open; } },
    h('summary', {}, h('strong', {}, 'Machine learning sessions'), h('div', { class: 'small muted' }, `Week ${week.n} · ${week.dates} · `, count), h('div', { class: 'bar', style: 'margin-top:8px' }, bar)),
    session && (session.videos.length || session.links?.length) ? [h('h2', {}, 'Videos this week'), h('p', { class: 'small muted' }, `Session ${session.n}. Tap a video to watch it and read its text version.`), h('div', { class: 'stack', style: 'margin-top:8px' }, sessionRows(ctx, session, vdata, notes)), h('a', { class: 'small', href: '#/watch/sessions', style: 'display:inline-block;margin-top:10px' }, 'All sessions')] : null,
    chips, body,
    week.introHtml ? h('details', { class: 'inner' }, h('summary', {}, 'About this week\'s videos'), h('p', { html: week.introHtml })) : null,
    h('details', { class: 'inner' }, h('summary', {}, 'This week is done when'), h('div', { class: 'plan', html: week.doneHtml })));
}
