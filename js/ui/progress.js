import { h, toast, saveFile } from '../dom.js';
import { stageCounts, STAGES, streak, lastDays } from '../review.js';
import { isWatched } from '../videos.js';
import { allVideos } from './watch.js';
import { courseSteps, courseStates } from '../courses.js';
import { loadCourse, stepRow, trackBar } from './steps.js';
import { buildBackup, parseBackup, NEW_PER_DAY, VOICES, RATES, defaultState } from '../store.js';

const COLORS = { learned: 'var(--good)', familiar: 'var(--accent)', learning: 'var(--muted)', new: 'var(--line)' };
let confirmReset = false;

export async function render(ctx, el) {
  const [cards, vids, toc, weeks] = await Promise.all([ctx.load('content/cards.json'), ctx.load('content/videos.json'), ctx.load('content/toc.json'), ctx.load('content/weeks.json')]);
  const all = allVideos(weeks, vids);
  const s = ctx.state;
  const counts = stageCounts(s, cards);
  const watched = all.filter((v) => isWatched(s, v)).length;
  const chapters = toc.parts.flatMap((p) => p.chapters);
  const readCount = chapters.filter((c) => s.read[`ch-${c.n}`]).length;
  const days = lastDays(s), max = Math.max(5, ...days.map((d) => d.reviews));
  const track = await trackData(ctx);
  el.append(h('h1', {}, 'Progress'),
    h('div', { class: 'grid2', style: 'margin:12px 0' }, track ? [tile(track.lessons, 'lessons read'), tile(track.exams, 'exams passed')] : null, tile(streak(s), 'day streak'), tile(counts.learned, 'cards learned')),
    track ? coursesBlock(ctx, track) : null,
    h('div', { class: 'card', style: 'margin-top:10px' }, h('strong', {}, 'Cards by stage'),
      h('div', { class: 'bar', style: 'margin:10px 0' }, [...STAGES].reverse().map((k) => h('i', { style: `width:${(100 * counts[k]) / cards.length}%;background:${COLORS[k]}` }))),
      h('div', { class: 'chips small' }, STAGES.map((k) => h('span', {}, h('b', { style: `color:${COLORS[k]}` }, '● '), `${counts[k]} ${k}`))),
      h('p', { class: 'small muted' }, 'Learned means about three weeks of memory and at least 3 reviews. A card you forget moves back down.')),
    h('div', { class: 'card', style: 'margin-top:10px' }, h('strong', {}, 'Reviews, last 7 days'),
      h('div', { style: 'display:flex;align-items:flex-end;gap:8px;height:96px;margin-top:12px' }, days.map((d) => h('div', { style: 'flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:4px;height:100%' },
        h('span', { class: 'small muted' }, d.reviews || ''), h('div', { style: `width:100%;border-radius:6px 6px 0 0;background:var(--accent);height:${Math.max(3, (60 * d.reviews) / max)}px;opacity:${d.reviews ? 1 : 0.25}` }), h('span', { class: 'small muted' }, d.label))))),
    h('div', { class: 'card', style: 'margin-top:10px' }, h('strong', {}, 'Machine learning notes'), h('div', { class: 'small muted', style: 'margin-top:4px' }, `${watched} of ${all.length} videos watched · ${readCount} of ${chapters.length} chapters read`)),
    settings(ctx));
}

const tile = (n, text) => h('div', { class: 'card tile' }, h('div', { class: 'big' }, n), h('div', { class: 'small muted' }, text));

function settings(ctx) {
  const s = ctx.state;
  const file = h('input', { type: 'file', accept: 'application/json,.json', id: 'restore', style: 'display:none', onChange: async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try { const next = parseBackup(await f.text()); ctx.update(() => next); toast('Backup restored'); ctx.rerender(); } catch (err) { toast(err.message); }
  } });
  return h('div', { class: 'card', style: 'margin-top:10px' }, h('strong', {}, 'Settings and backup'),
    h('div', { class: 'row', style: 'margin:10px 0' }, h('label', { for: 'perday', class: 'grow' }, 'New cards per day'),
      h('select', { id: 'perday', onChange: (e) => ctx.update((st) => ({ ...st, settings: { ...st.settings, newPerDay: +e.target.value } })) }, NEW_PER_DAY.map((n) => h('option', { value: n, selected: n === s.settings.newPerDay }, n)))),
    h('div', { class: 'row', style: 'margin:10px 0' }, h('label', { for: 'voice', class: 'grow' }, 'Reading voice'),
      h('select', { id: 'voice', onChange: (e) => ctx.update((st) => ({ ...st, settings: { ...st.settings, voice: e.target.value } })) }, VOICES.map((v) => h('option', { value: v, selected: v === s.settings.voice }, v === 'heart' ? 'Heart' : 'Emma')))),
    h('div', { class: 'row', style: 'margin:10px 0' }, h('label', { for: 'rate', class: 'grow' }, 'Reading speed'),
      h('select', { id: 'rate', onChange: (e) => ctx.update((st) => ({ ...st, settings: { ...st.settings, rate: +e.target.value } })) }, RATES.map((r) => h('option', { value: r, selected: r === s.settings.rate }, `${r}×`)))),
    h('div', { class: 'row', style: 'margin:10px 0' }, h('label', { for: 'farsi', class: 'grow' }, 'Farsi explanations (\u0641\u0627\u0631\u0633ی)', h('div', { class: 'small muted' }, 'Shows a Farsi explanation under the English one, where it exists.')),
      h('button', { type: 'button', id: 'farsi', role: 'switch', 'aria-checked': String(s.settings.farsi), class: `switch ${s.settings.farsi ? 'on' : ''}`, onClick: () => { ctx.update((st) => ({ ...st, settings: { ...st.settings, farsi: !st.settings.farsi } })); ctx.rerender(); } }, h('i', {}))),
    h('p', { class: 'small muted' }, 'Your progress stays on this phone. Save a backup file before you clear Safari data or change phones.'),
    h('div', { class: 'row', style: 'flex-wrap:wrap' },
      h('button', { type: 'button', class: 'btn small', onClick: () => saveFile(`ai-path-backup-${new Date().toISOString().slice(0, 10)}.json`, buildBackup(ctx.state), 'application/json') }, 'Save backup'),
      h('button', { type: 'button', class: 'btn small', onClick: () => file.click() }, 'Restore backup'), file,
      h('button', { type: 'button', class: `btn small ${confirmReset ? 'danger' : ''}`, onClick: () => { if (!confirmReset) { confirmReset = true; ctx.rerender(); return; } confirmReset = false; ctx.update(() => defaultState()); toast('Progress reset'); ctx.rerender(); } }, confirmReset ? 'Tap again to erase everything' : 'Reset progress')));
}

async function trackData(ctx) {
  const catalog = await ctx.load('content/courses/catalog.json').catch(() => null);
  const ready = catalog?.courses.filter((c) => c.state === 'ready') ?? [];
  if (!ready.length) return null;
  const rows = await Promise.all(ready.map(async (course) => { const data = await loadCourse(ctx, course.id); return { course, data, steps: courseSteps(ctx.state, course, data.index, data.files) }; }));
  const read = (r) => r.data.index.sections.filter((s) => `${r.course.id}/${s.id}` in ctx.state.courses.read).length;
  const sum = (fn) => rows.reduce((n, r) => n + fn(r), 0);
  return { rows, courses: ready, states: courseStates(catalog, ctx.state), lessons: `${sum(read)} / ${sum((r) => r.data.index.sections.length)}`,
    exams: `${rows.filter((r) => r.steps.find((s) => s.key === 'exam').done).length} / ${rows.length}` };
}

const coursesBlock = (ctx, { rows, courses, states }) => h('div', { class: 'card' }, h('strong', {}, 'Courses'), trackBar(courses, states),
  rows.map(({ course, data }) => h('a', { class: 'course-row', href: `#/courses/${course.id}` }, h('strong', {}, course.title), stepRow(ctx, course, data))),
  h('a', { class: 'btn wide', style: 'margin-top:8px', href: '#/proof' }, 'Proof of work'));
