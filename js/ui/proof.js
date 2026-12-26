import { h, saveFile } from '../dom.js';
import { localDate } from '../store.js';
import { proofEntry, proofHtml, cvLine } from '../proof.js';

const FIX = { exam: ['exam', 'Take the exam'], practical: ['practical', 'Open the practical'] };

export async function render(ctx, el) {
  const catalog = await ctx.load('content/courses/catalog.json');
  const courses = await Promise.all(catalog.courses.filter((c) => c.state === 'ready').map(async (course) => ({ course, exam: await ctx.load(`content/courses/${course.id}/exam.json`) })));
  const entries = () => courses.map(({ course, exam }) => proofEntry(course, exam, ctx.state));

  const count = h('p', { class: 'small muted' });
  const download = h('button', { type: 'button', class: 'btn primary wide', onClick: () => saveFile('project-proof.html', proofHtml(entries(), { name: ctx.state.proof.name, date: localDate() }), 'text/html') }, 'Download proof page');
  const summary = () => {
    const done = entries().filter((e) => e.complete).length;
    count.textContent = `${done} of ${courses.length} courses complete. Only complete ones go into the file.`;
    download.disabled = !done;
  };
  const save = (fn) => ctx.update((st) => ({ ...st, proof: fn(st.proof) }));

  el.append(h('a', { class: 'small', href: '#/courses' }, '‹ All courses'), h('h1', {}, 'Proof of work'),
    h('p', { class: 'muted' }, 'One entry per course: a public project, its measured result and a line for your CV. An entry is complete with the exam passed, the practical passed, a link and a result.'),
    h('div', { class: 'card' }, h('label', { class: 'field' }, h('span', {}, 'Your name on the page (optional)'),
      h('input', { type: 'text', id: 'proof-name', autocomplete: 'name', value: ctx.state.proof.name, onInput: (e) => save((p) => ({ ...p, name: e.target.value })) }))),
    h('div', { class: 'stack', style: 'margin-top:10px' }, courses.map((c) => courseCard(ctx, c, save, summary))),
    h('div', { style: 'margin-top:16px' }, download, count,
      h('p', { class: 'small muted' }, 'The download is one self-contained HTML file that you can host anywhere. It says that the exam and practical are self-assessed.')));
  summary();
}

function courseCard(ctx, { course, exam }, save, changed) {
  const { practical } = exam;
  const saved = () => ctx.state.proof.entries[course.id] ?? { link: '', result: '', cv: '' };
  const edit = (patch) => { save((p) => ({ ...p, entries: { ...p.entries, [course.id]: { ...saved(), ...patch } } })); paint(); };
  const status = h('span', { class: 'pill' }), missing = h('ul', { class: 'missing' });
  const suggest = () => cvLine(practical.cvLine, saved().result, saved().cv);
  const cv = practical ? h('textarea', { rows: 3, 'data-field': 'cv', onInput: (e) => edit({ cv: e.target.value }), onBlur: () => { cv.value = suggest(); } }) : null;
  const reset = h('button', { type: 'button', class: 'btn small', onClick: () => edit({ cv: '' }) }, 'Use the suggested line');
  const input = (field, label, props) => h('label', { class: 'field' }, h('span', {}, label), h('input', { ...props, 'data-field': field, value: saved()[field], onInput: (e) => edit({ [field]: e.target.value }) }));

  const paint = () => {
    const entry = proofEntry(course, exam, ctx.state);
    status.textContent = entry.complete ? 'Complete' : 'Not complete';
    status.className = `pill ${entry.complete ? 'done' : 'next'}`;
    missing.replaceChildren(...entry.missing.map((m) => h('li', {}, m.text, FIX[m.what] && practical ? [' · ', h('a', { href: `#/courses/${course.id}/${FIX[m.what][0]}` }, FIX[m.what][1])] : null)));
    if (cv) {
      if (document.activeElement !== cv) cv.value = suggest();
      reset.hidden = !saved().cv;
    }
    changed();
  };

  const card = h('div', { class: 'card proof', 'data-course': course.id }, h('div', { class: 'row' }, h('strong', { class: 'grow' }, course.title), status), missing,
    practical ? [
      input('link', 'Project link (public repository)', { type: 'url', inputmode: 'url', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'https://github.com/you/project' }),
      input('result', 'Measured result', { type: 'text', placeholder: 'for example: 14 of 15 cases right, up from 9' }),
      h('label', { class: 'field' }, h('span', {}, 'CV line'), cv), reset,
    ] : null);
  paint();
  return card;
}
