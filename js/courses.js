// Course logic with no DOM: progress, flags, quiz scoring, exam draws and the practical. State shape: see store.js.
export const PASS_MARK = 0.8;
export const EXAM_SIZE = 15;
export const CHECK_SIZE = 3;
export const NO_LICENCE = 'The source repository has no licence, so nothing is copied from it. What you read here is original writing.';

// "about 10 hours" reads better than "about 600 minutes"
export const duration = (minutes) => (minutes < 120 ? `${minutes} minutes` : `${Math.round(minutes / 30) / 2} hours`);

export const passCount = (total) => Math.ceil(total * PASS_MARK);

// Fisher-Yates on a copy.
function shuffled(items, rng) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Takes `size` questions (all of them when there are fewer).
export const drawExam = (questions, size, rng) => shuffled(questions, rng).slice(0, size);

// Bank exam: one question per section in turn until the exam is full, so sections differ by one at most
// (unless a section runs out). Which section gets the extra one is random, and so is the order.
export function drawSpread(bank, size, rng) {
  const sections = new Map();
  for (const q of shuffled(bank, rng)) sections.set(q.section, [...(sections.get(q.section) ?? []), q]);
  const queues = shuffled([...sections.values()], rng);
  const out = [];
  for (let round = 0; out.length < size && queues.some((g) => round < g.length); round++) {
    for (const g of queues) if (round < g.length && out.length < size) out.push(g[round]);
  }
  return shuffled(out, rng);
}

// A new option order for every attempt; validate.mjs rejects questions that depend on the written order.
export function shuffleOptions(question, rng) {
  const order = shuffled(question.options.map((_, i) => i), rng);
  return { ...question, options: order.map((i) => question.options[i]), answer: order.indexOf(question.answer) };
}

export const drawBankExam = (bank, size, rng) => drawSpread(bank, size, rng).map((q) => shuffleOptions(q, rng));

export function scoreAnswers(questions, answers) {
  const score = questions.filter((q, i) => answers[i] === q.answer).length;
  return { score, total: questions.length, passed: score >= passCount(questions.length) };
}

const withCourses = (state, patch) => ({ ...state, courses: { ...state.courses, ...patch } });

function mergeExam(before, result) {
  const better = !before || result.score / result.total > before.best / before.total;
  return { best: better ? result.score : before.best, total: better ? result.total : before.total, passed: Boolean(before?.passed || result.passed) };
}

// `bank` keeps the results of the bank exam apart: a pass from the lesson quizzes is not a pass of the bank.
export function recordExam(state, courseId, result, now = new Date()) {
  const before = state.courses.exams[courseId];
  const bank = result.bank ? mergeExam(before?.bank, result) : before?.bank;
  const exam = { ...mergeExam(before, result), at: now.toISOString(), ...(bank ? { bank } : {}) };
  return withCourses(state, { exams: { ...state.courses.exams, [courseId]: exam } });
}

export const examPassed = (state, courseId, hasBank) => {
  const exam = state.courses.exams[courseId];
  return (hasBank ? exam?.bank?.passed : exam?.passed) === true;
};

// Only ticks for lines the rubric still has are counted.
export function practicalScore(practical, state, courseId) {
  const ticked = state.practicals[courseId]?.ticked ?? {};
  const points = practical.rubric.reduce((sum, r) => sum + (ticked[r.id] ? r.points : 0), 0);
  return { points, passed: points >= practical.pass };
}

export function toggleRubric(state, courseId, itemId, now = new Date()) {
  const ticked = { ...state.practicals[courseId]?.ticked };
  if (ticked[itemId]) delete ticked[itemId]; else ticked[itemId] = true;
  return { ...state, practicals: { ...state.practicals, [courseId]: { ticked, at: now.toISOString() } } };
}

export const recordCheck = (state, courseId, sectionId, result, now = new Date()) =>
  withCourses(state, { checks: { ...state.courses.checks, [`${courseId}/${sectionId}`]: { score: result.score, total: result.total, at: now.toISOString() } } });

export function markRead(state, courseId, section, on) {
  const read = { ...state.courses.read };
  if (on) read[`${courseId}/${section.id}`] = section.hash; else delete read[`${courseId}/${section.id}`];
  return withCourses(state, { read });
}

export function toggleTask(state, courseId, taskId) {
  const tasks = { ...state.courses.tasks };
  const key = `${courseId}/${taskId}`;
  if (tasks[key]) delete tasks[key]; else tasks[key] = true;
  return withCourses(state, { tasks });
}

export function sectionFlags(state, courseId, section) {
  const stored = state.courses.read[`${courseId}/${section.id}`];
  return { read: stored !== undefined, changedSinceRead: stored !== undefined && stored !== section.hash, noteStale: Boolean(section.noteStale) };
}

// Counts only what still exists in the course index, so a section removed upstream does not inflate progress.
export function courseProgress(state, courseId, index) {
  return {
    read: index.sections.filter((s) => `${courseId}/${s.id}` in state.courses.read).length,
    total: index.sections.length,
    tasksDone: index.tasks.filter((t) => state.courses.tasks[`${courseId}/${t.id}`]).length,
    tasksTotal: index.tasks.length,
    examPassed: state.courses.exams[courseId]?.passed === true,
  };
}

// done = exam passed; the first ready course that is not done is current, the next is next, the rest later.
export function courseStates(catalog, state) {
  const out = {};
  let seen = 0;
  for (const c of catalog.courses) {
    if (c.state !== 'ready') out[c.id] = 'coming';
    else if (state.courses.exams[c.id]?.passed) out[c.id] = 'done';
    else out[c.id] = ['current', 'next'][seen++] ?? 'later';
  }
  return out;
}

export const nextSection = (courseId, index, state) => index.sections.find((s) => !(`${courseId}/${s.id}` in state.courses.read))?.id ?? null;

// Lessons titled "RAG · The problem" belong to the part "RAG". Consecutive lessons of one part form a group.
export function groupSections(sections) {
  const groups = [];
  sections.forEach((s, i) => {
    const [, part = null, short = s.title] = /^(.+?) · (.+)$/.exec(s.title) ?? [];
    if (!groups.length || groups.at(-1).name !== part) groups.push({ name: part, items: [] });
    groups.at(-1).items.push({ ...s, short, n: i + 1 });
  });
  return groups;
}

// The four steps of a course. `files` is its exam.json: { bank, practical }.
export function courseSteps(state, course, index, { bank, practical }) {
  const p = courseProgress(state, course.id, index), exam = state.courses.exams[course.id];
  const result = bank?.length ? exam?.bank : exam;
  const steps = [
    { key: 'lessons', label: 'Lessons', text: `${p.read}/${p.total}`, done: p.total > 0 && p.read === p.total },
    { key: 'labs', label: 'Labs', text: `${p.tasksDone}/${p.tasksTotal}`, done: p.tasksDone === p.tasksTotal },
    { key: 'exam', label: 'Exam', text: result ? `${result.best}/${result.total}` : 'to do', done: examPassed(state, course.id, Boolean(bank?.length)) },
  ];
  if (practical) { const score = practicalScore(practical, state, course.id); steps.push({ key: 'practical', label: 'Practical', text: score.points ? `${score.points}/100` : 'to do', done: score.passed }); }
  return steps;
}

// What to do now in this course, or null when all of it is done.
export function nextStep(state, course, index, files) {
  const base = `#/courses/${course.id}`, open = new Set(courseSteps(state, course, index, files).filter((s) => !s.done).map((s) => s.key));
  const section = index.sections.find((s) => s.id === nextSection(course.id, index, state));
  if (section) return { kind: 'lesson', text: `Next lesson: ${section.title}`, button: index.sections[0] === section ? 'Start' : 'Continue', href: `${base}/${section.id}` };
  const task = index.tasks.find((t) => !state.courses.tasks[`${course.id}/${t.id}`]);
  if (task) return { kind: 'lab', text: `Next lab, at your laptop: ${task.title}`, button: 'Open the lab', href: `${base}/task/${task.id}` };
  if (open.has('exam')) return { kind: 'exam', text: 'Lessons and labs are done. Time for the exam.', button: 'Take the exam', href: `${base}/exam` };
  if (open.has('practical')) return { kind: 'practical', text: `Practical: ${files.practical.title}`, button: 'Open the practical', href: `${base}/practical` };
  return null;
}

// Order for new cards: 0 = from something you read, 1 = from the current course, 2 = the rest.
export const cardRank = (state, currentId) => (c) => {
  if (c.course ? `${c.course}/${c.section}` in state.courses.read : c.ch && state.read[`ch-${c.ch}`]) return 0;
  return c.course && c.course === currentId ? 1 : 2;
};

export const currentCourse = (catalog, state) => {
  const states = courseStates(catalog, state);
  return catalog.courses.find((c) => states[c.id] === 'current') ?? null;
};
