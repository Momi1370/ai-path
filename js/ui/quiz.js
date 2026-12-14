import { h } from '../dom.js';

// Runs a multiple-choice quiz inside `el`: one question at a time, then the score.
// opts: { title, questions: [{id, q, options, answer}], passCount, onDone({score, total, passed}) }
export function runQuiz(ctx, el, { title, questions, passCount, onDone }) {
  const answers = [];
  let i = 0;
  const paint = () => {
    el.replaceChildren();
    if (i >= questions.length) return result();
    const q = questions[i];
    el.append(h('div', { class: 'label' }, `${title} · question ${i + 1} of ${questions.length}`), h('p', { style: 'font-weight:600;margin:8px 0' }, q.q),
      h('div', { class: 'stack' }, q.options.map((o, k) => h('button', { type: 'button', class: 'btn wide quiz-opt', style: 'justify-content:flex-start;text-align:left;height:auto;padding:10px 16px', onClick: () => { answers[i] = k; i++; paint(); } }, `${String.fromCharCode(97 + k)}) ${o}`))));
  };
  const result = () => {
    const score = questions.filter((q, k) => answers[k] === q.answer).length;
    const passed = score >= passCount;
    const wrong = questions.map((q, k) => ({ q, k })).filter(({ q, k }) => answers[k] !== q.answer);
    el.append(h('h2', {}, `${score} of ${questions.length}`), h('p', { class: 'muted' }, passed ? `Passed (the pass mark is ${passCount}).` : `Not yet: you need ${passCount} to pass.`),
      wrong.length ? h('div', { class: 'stack' }, h('div', { class: 'label' }, 'What to look at again'), wrong.map(({ q }) => h('div', { class: 'card' }, h('strong', {}, q.q), h('div', { class: 'small' }, `Answer: ${String.fromCharCode(97 + q.answer)}) ${q.options[q.answer]}`)))) : h('p', {}, 'Every answer was right.'),
      h('button', { type: 'button', class: 'btn primary wide', style: 'margin-top:12px', onClick: () => onDone({ score, total: questions.length, passed }) }, 'Done'));
  };
  paint();
}
