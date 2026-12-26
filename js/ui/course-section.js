import { h } from '../dom.js';
import { sectionFlags, markRead, recordCheck, passCount, CHECK_SIZE, NO_LICENCE } from '../courses.js';
import { runQuiz } from './quiz.js';
import { courseVideos, courseVideoRow } from './watch.js';

let view = '';   // 'lesson' or 'source'; '' picks by whether the section has a note

export async function renderSection(ctx, el, course, index, sectionId) {
  const meta = index.sections.find((s) => s.id === sectionId);
  if (!meta) return notFound(el, course);
  const [page, track, vdata] = await Promise.all([ctx.load(`content/courses/${course.id}/s/${sectionId}.json`), courseVideos(ctx), ctx.load('content/videos.json')]);
  const videos = track.find((c) => c.id === course.id)?.videos.filter((v) => v.section === sectionId) ?? [];
  const flags = sectionFlags(ctx.state, course.id, meta);
  const open = course.license === null;   // no licence: there is no source text to show
  const showing = open ? 'lesson' : view || (meta.hasNote ? 'lesson' : 'source');
  const originals = () => page.files.map((f, k) => [k ? ', ' : '', h('a', { href: f.url, target: '_blank', rel: 'noopener' }, f.path)]);
  const i = index.sections.findIndex((s) => s.id === sectionId);
  const prev = index.sections[i - 1], next = index.sections[i + 1];

  el.append(h('a', { class: 'small', href: `#/courses/${course.id}` }, `‹ ${course.title}`), h('h1', {}, page.title),
    h('div', { class: 'row small muted' }, h('span', { class: 'grow' }, `Lesson ${i + 1} of ${index.sections.length} · ${meta.minutes} min`),
      flags.read ? h('span', { class: 'pill done' }, 'Read') : null, flags.changedSinceRead ? h('span', { class: 'pill next' }, 'Changed since you read') : null, flags.noteStale ? h('span', { class: 'pill next' }, 'Note out of date') : null),
    open ? null : h('div', { class: 'chips', style: 'margin:12px 0' }, [['lesson', 'Lesson'], ['source', 'Source']].map(([k, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(showing === k), onClick: () => { view = k; ctx.rerender(); } }, label))));

  if (showing === 'lesson') {
    if (!meta.hasNote) el.append(h('div', { class: 'card empty' }, open ? 'There is no study note for this section yet. Read the original at the link below.' : 'There is no study note for this section yet. Read the source text instead.'));
    else {
      if (page.noteStale) el.append(h('div', { class: 'card', style: 'margin-bottom:10px' }, `This note was written from an older version of the source. Check ${open ? 'the original files' : 'the Source view'} for what changed.`));
      el.append(h('article', { class: 'read', html: page.lessonHtml }));
      if (page.exampleHtml) el.append(h('div', { class: 'example' }, h('div', { class: 'label' }, 'Example'), h('article', { class: 'read', html: page.exampleHtml })));
    }
    if (videos.length) el.append(h('h2', {}, videos.length > 1 ? 'Videos (optional)' : 'Video (optional)'), h('div', { class: 'stack' }, videos.map((v) => courseVideoRow(ctx, vdata, v))));
    if (open) el.append(h('div', { class: 'card small', style: 'margin-top:14px' }, h('p', { style: 'margin:0 0 6px' }, `Course by Dataminded Academy. ${NO_LICENCE}`), 'Original files: ', originals()));
  } else {
    el.append(h('article', { class: 'read', html: page.sourceHtml }),
      h('p', { class: 'small muted' }, `Source text by Dataminded Academy, ${course.license} licence. Original: `, originals()));
  }

  const readBtn = h('button', { type: 'button', class: `btn ${flags.read && !flags.changedSinceRead ? '' : 'primary'} wide`, style: 'margin-top:14px', onClick: () => { ctx.update((st) => markRead(st, course.id, meta, !(flags.read && !flags.changedSinceRead))); ctx.rerender(); } },
    flags.read && !flags.changedSinceRead ? 'Marked as read. Tap to undo' : 'Mark as read');
  el.append(readBtn);

  if (page.cards.length) el.append(h('button', { type: 'button', class: 'btn wide', style: 'margin-top:8px', onClick: () => ctx.startReview(page.cards.map((c) => c.id), page.title) }, `Review these ${page.cards.length} cards`));

  if (page.quiz.length) {
    const box = h('div', { class: 'card', style: 'margin-top:14px' });
    const last = ctx.state.courses.checks[`${course.id}/${sectionId}`];
    const start = () => { box.replaceChildren(); runQuiz(ctx, box, { title: 'Lesson check', questions: page.quiz.slice(0, CHECK_SIZE), passCount: passCount(Math.min(CHECK_SIZE, page.quiz.length)), onDone: (r) => { ctx.update((st) => recordCheck(st, course.id, sectionId, r)); ctx.rerender(); } }); };
    box.append(h('strong', {}, 'Lesson check'), h('p', { class: 'small muted' }, last ? `Last result: ${last.score} of ${last.total}.` : `${Math.min(CHECK_SIZE, page.quiz.length)} questions on this lesson.`), h('button', { type: 'button', class: 'btn wide', onClick: start }, last ? 'Take it again' : 'Take the check'));
    el.append(box);
  }

  el.append(h('div', { class: 'row', style: 'margin-top:14px;justify-content:space-between' },
    prev ? h('a', { class: 'btn small', href: `#/courses/${course.id}/${prev.id}` }, '‹ Previous') : h('span'),
    h('a', { class: `btn small ${flags.read ? 'primary' : ''}`, href: `#/courses/${course.id}${next ? `/${next.id}` : ''}` }, next ? 'Next lesson ›' : 'Labs and exam ›')));
}

function notFound(el, course) {
  el.append(h('div', { class: 'card empty' }, 'Section not found. It may have been removed from the source.'), h('a', { href: `#/courses/${course.id}` }, `‹ ${course.title}`));
}
