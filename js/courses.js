// Course logic with no DOM: progress, flags, quiz scoring and exam draws. State shape: see store.js (state.courses).
export const PASS_MARK = 0.8;
export const EXAM_SIZE = 15;
export const CHECK_SIZE = 3;

export const passCount = (total) => Math.ceil(total * PASS_MARK);

// Fisher-Yates on a copy; takes the first `size` (all of them when there are fewer).
export function drawExam(questions, size, rng) {
  const a = [...questions];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, size);
}

export function scoreAnswers(questions, answers) {
  const score = questions.filter((q, i) => answers[i] === q.answer).length;
  return { score, total: questions.length, passed: score >= passCount(questions.length) };
}

const withCourses = (state, patch) => ({ ...state, courses: { ...state.courses, ...patch } });

export function recordExam(state, courseId, result, now = new Date()) {
  const before = state.courses.exams[courseId];
  const better = !before || result.score / result.total > before.best / before.total;
  const exam = { best: better ? result.score : before.best, total: better ? result.total : before.total, passed: Boolean(before?.passed || result.passed), at: now.toISOString() };
  return withCourses(state, { exams: { ...state.courses.exams, [courseId]: exam } });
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
