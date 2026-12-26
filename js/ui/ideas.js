import { h } from '../dom.js';

const load = (ctx) => ctx.load('content/courses/ideas.json').catch(() => ({ groups: [] }));
const short = (title) => title.replace(/ \([^)]*\)$/, '');

// The groups at the top of Notes: each opens one page that you can read from top to bottom.
export async function ideasBlock(ctx) {
  const { groups } = await load(ctx);
  if (!groups.length) return null;
  return [h('h2', {}, 'Key ideas'), h('p', { class: 'small muted' }, 'What it is, how it works and an example, for every important idea in the six courses.'),
    h('div', { class: 'card rows' }, groups.map((g, i) => h('a', { class: 'lesson', href: `#/notes/i/${g.id}` }, h('span', { class: 'num' }, i + 1),
      h('span', { class: 'grow' }, h('div', {}, g.title), h('div', { class: 'small muted' }, g.ideas.map((x) => short(x.title)).join(', '))), h('span', { class: 'chev', 'aria-hidden': 'true' }, '›'))))];
}

export async function ideasPage(ctx, el, groupId, ideaId) {
  const { groups } = await load(ctx);
  const at = groups.findIndex((g) => g.id === groupId), group = groups[at];
  const back = h('a', { class: 'btn small', href: '#/notes' }, '‹ Notes');
  if (!group) { el.append(back, h('div', { class: 'card empty', style: 'margin-top:12px' }, 'There is no such page in the key ideas.')); return; }
  const link = (g, label) => (g ? h('a', { class: 'btn small', href: `#/notes/i/${g.id}` }, label) : h('span'));
  el.append(back, h('p', { class: 'label', style: 'margin-top:16px' }, `Key ideas · ${at + 1} of ${groups.length}`), h('h1', {}, group.title),
    h('div', { class: 'chips', style: 'margin:12px 0' }, group.ideas.map((x) => h('a', { class: 'chip', href: `#/notes/i/${group.id}/${x.id}` }, short(x.title)))),
    h('div', { class: 'stack' }, group.ideas.map(idea)),
    h('div', { class: 'row', style: 'margin-top:14px;justify-content:space-between' }, link(groups[at - 1], '‹ Previous'), link(groups[at + 1], `${groups[at + 1]?.title} ›`)));
  const target = ideaId && document.getElementById(ideaId);
  if (target) requestAnimationFrame(() => target.scrollIntoView()); else window.scrollTo(0, 0);
}

const idea = (x) => h('section', { class: 'card idea', id: x.id }, h('h2', {}, x.title),
  h('p', { class: 'what', html: x.what }),
  h('p', { class: 'label' }, 'How it works'), h('p', { html: x.how }),
  h('div', { class: 'example' }, h('p', { class: 'label' }, 'Example'), h('p', { html: x.example })),
  h('a', { class: 'small', href: `#/courses/${x.course}/${x.section}` }, `Lesson: ${x.lesson} ›`));
