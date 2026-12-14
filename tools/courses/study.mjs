// A study note (courses/<course>/study/<section>.md): front matter, then `## Lesson`, `## Cards`, `## Quiz`.
export const LESSON_WORDS = [150, 400];
export const CARDS = [3, 6];
export const QUIZ_QUESTIONS = 3;

const sectionOf = (body, name) => new RegExp(`^## ${name}\\s*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm').exec(body)?.[1].trim() ?? '';

export function parseStudy(text) {
  const fm = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  const meta = Object.fromEntries((fm?.[1] ?? '').split('\n').map((l) => /^([\w-]+):\s*(.*)$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2].trim()]));
  const body = fm ? text.slice(fm[0].length) : text;
  const lesson = sectionOf(body, 'Lesson');
  const cards = sectionOf(body, 'Cards').split('\n').map((l) => /^- (.+?)\s+::\s+(.+)$/.exec(l)).filter(Boolean).map((m) => ({ front: m[1].trim(), back: m[2].trim() }));
  const quiz = sectionOf(body, 'Quiz').split(/\n\s*\n/).map((block) => {
    const lines = block.split('\n');
    const q = /^\d+\.\s+(.+)$/.exec(lines[0])?.[1];
    if (!q) return null;
    const options = lines.map((l) => /^\s+- [a-z]\)\s+(.+)$/.exec(l)?.[1]).filter(Boolean);
    const letter = lines.map((l) => /^\s+Answer:\s*([a-z])\s*$/.exec(l)?.[1]).find(Boolean);
    return { q, options, answer: letter ? letter.charCodeAt(0) - 97 : -1 };
  }).filter(Boolean);
  return { section: meta.section ?? '', sourceHash: meta.source_hash ?? '', lesson, words: lesson ? lesson.split(/\s+/).length : 0, cards, quiz };
}

export function studyProblems(study, section) {
  const p = [];
  if (study.section !== section.id) p.push(`note is for section ${study.section || '(none)'}, not ${section.id}`);
  if (study.words < LESSON_WORDS[0] || study.words > LESSON_WORDS[1]) p.push(`lesson has ${study.words} words (needs ${LESSON_WORDS[0]} to ${LESSON_WORDS[1]})`);
  if (study.cards.length < CARDS[0] || study.cards.length > CARDS[1]) p.push(`${study.cards.length} cards (needs ${CARDS[0]} to ${CARDS[1]})`);
  if (study.quiz.length !== QUIZ_QUESTIONS) p.push(`${study.quiz.length} quiz questions (needs ${QUIZ_QUESTIONS})`);
  study.quiz.forEach((q, i) => {
    if (q.options.length < 3) p.push(`question ${i + 1} has ${q.options.length} options (needs at least 3)`);
    else if (q.answer < 0 || q.answer >= q.options.length) p.push(`question ${i + 1}: answer ${q.answer < 0 ? '(none)' : String.fromCharCode(97 + q.answer)} is not one of the options`);
  });
  return p;
}

export const isStale = (study, section) => study.sourceHash !== section.hash;
