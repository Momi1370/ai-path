import { h } from '../dom.js';
import { practicalScore, toggleRubric, duration } from '../courses.js';

// The practical exam: brief, what to hand in, and a rubric you score yourself.
export function renderPractical(ctx, el, course, practical) {
  el.append(h('a', { class: 'small', href: `#/courses/${course.id}` }, `‹ ${course.title}`));
  if (!practical) return el.append(h('div', { class: 'card empty' }, 'This course has no practical exam yet.'));

  const points = h('strong', { class: 'big' }), verdict = h('span', { class: 'pill' }), fill = h('i', {});
  const proofLink = h('a', { class: 'btn wide', href: '#/proof', style: 'margin-top:10px' }, 'Add it to your proof page');
  const rows = practical.rubric.map((r) => h('button', { type: 'button', class: 'rubric', role: 'checkbox', onClick: () => { ctx.update((st) => toggleRubric(st, course.id, r.id)); paint(); } },
    h('span', { class: 'box', 'aria-hidden': 'true' }, '✓'), h('span', { class: 'grow', html: r.text }), h('span', { class: 'pill' }, `${r.points} pt`)));
  const paint = () => {
    const ticked = ctx.state.practicals[course.id]?.ticked ?? {};
    practical.rubric.forEach((r, i) => rows[i].setAttribute('aria-checked', String(Boolean(ticked[r.id]))));
    const score = practicalScore(practical, ctx.state, course.id);
    points.textContent = `${score.points} / 100`;
    verdict.textContent = score.passed ? 'Passed' : `Pass at ${practical.pass}`;
    verdict.className = `pill ${score.passed ? 'done' : 'next'}`;
    fill.setAttribute('style', `width:${score.points}%;background:var(${score.passed ? '--good' : '--accent'})`);
    proofLink.hidden = !score.passed;
  };

  el.append(h('h1', {}, practical.title),
    h('p', { class: 'small muted' }, `Practical exam · about ${duration(practical.minutes)} · pass at ${practical.pass} of 100 · `, h('span', { class: 'pill' }, 'Self-assessed')),
    h('article', { class: 'read', html: practical.brief }),
    h('h2', {}, 'Hand in'), h('article', { class: 'read', html: practical.handIn }),
    h('h2', {}, 'Rubric'), h('p', { class: 'small muted' }, 'Tick a line only when someone else could check it in what you hand in.'),
    // the total sticks to the bottom only while the rubric is on screen: it cannot leave this wrapper
    h('div', {}, h('div', { class: 'card rubric-list' }, rows),
      h('div', { class: 'card total', role: 'status' }, h('div', { class: 'row' }, h('span', { class: 'grow' }, points, h('span', { class: 'small muted' }, ' points')), verdict), h('div', { class: 'bar', style: 'margin-top:8px' }, fill))),
    proofLink);
  paint();
}
