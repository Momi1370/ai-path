import { h } from '../dom.js';

const letter = (k) => `${String.fromCharCode(97 + k)})`;
// question and option text is HTML, rendered and sanitised when the content is built
const answerLine = (kind, label, q, k) => h('div', { class: `small ${kind}` }, `${label}: ${letter(k)} `, h('span', { html: q.options[k] }));

// Runs a multiple-choice quiz inside `el`: one question at a time, then the score.
// opts: { title, questions: [{id, q, options, answer}], passCount, onDone({score, total, passed}) }
// onResult(result, answers) runs as soon as the score shows; `answers` shows that result again;
// review(question) adds to each wrong answer (and then the chosen option is shown too).
export function runQuiz(ctx, el, { title, questions, passCount, onDone, onResult, review, answers: given }) {
  const answers = given ? [...given] : [];
  let i = answers.length;
  const paint = () => {
    el.replaceChildren();
    if (i >= questions.length) return result();
    const q = questions[i];
    el.append(h('div', { class: 'label' }, `${title} · question ${i + 1} of ${questions.length}`), h('div', { class: 'q', html: q.q }),
      h('div', { class: 'stack' }, q.options.map((o, k) => h('button', { type: 'button', class: 'btn wide quiz-opt', onClick: () => { answers[i] = k; i++; paint(); } }, h('span', {}, letter(k)), h('span', { html: o })))));
  };
  const result = () => {
    const score = questions.filter((q, k) => answers[k] === q.answer).length;
    const passed = score >= passCount;
    const outcome = { score, total: questions.length, passed };
    if (!given) onResult?.(outcome, answers);
    const wrong = questions.map((q, k) => ({ q, k })).filter(({ q, k }) => answers[k] !== q.answer);
    el.append(h('h2', { class: 'score' }, `${score} of ${questions.length}`), h('p', { class: passed ? 'right' : 'muted' }, passed ? `Passed (the pass mark is ${passCount}).` : `Not yet: you need ${passCount} to pass.`),
      wrong.length ? h('div', { class: 'stack' }, h('div', { class: 'label' }, 'What to look at again'), wrong.map(({ q, k }) => h('div', { class: 'card wrong' }, h('div', { class: 'q', html: q.q }),
        review ? answerLine('yours', 'Your answer', q, answers[k]) : null, answerLine(review ? 'right' : '', 'Answer', q, q.answer), review?.(q)))) : h('p', {}, 'Every answer was right.'),
      h('button', { type: 'button', class: 'btn primary wide', style: 'margin-top:12px', onClick: () => onDone(outcome) }, 'Done'));
  };
  paint();
}
