// Builds content/courses/** from the plan repo's courses/ folder: the catalog, one index per course,
// one page per section and per exercise, one exam file (bank and practical), the key ideas and the videos. Returns the review cards and
// search entries to merge into the app's own, and the form problems found in the files we write ourselves.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadCatalog } from './catalog.mjs';
import { fnv } from './clean.mjs';
import { parseStudy, isStale } from './study.mjs';
import { parseBank, parsePractical } from './exam.mjs';
import { parseGuide, guideProblems } from './guide.mjs';
import { renderCourseMarkdown, renderCourseInline } from './render.mjs';
import { buildIdeas, buildVideos } from './extras.mjs';

const readJson = (p, fallback) => readFile(p, 'utf8').then(JSON.parse, () => fallback);
const readText = (p) => readFile(p, 'utf8').catch(() => null);
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const words = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0);

function examData(courseId, bankText, practicalText, problems) {
  const bank = bankText === null ? null : parseBank(bankText).map((q, i) => ({
    id: `${courseId}/bank#${i + 1}`, section: q.section, q: (q.q.includes('\n') ? renderCourseMarkdown : renderCourseInline)(q.q),
    options: q.options.map((o) => renderCourseInline(o)), answer: q.answer, why: renderCourseInline(q.why),
  }));
  if (practicalText === null) return { bank, practical: null };
  const { stray, rubric, brief, handIn, ...rest } = parsePractical(practicalText);
  problems.push(...stray);
  return { bank, practical: { ...rest, brief: renderCourseMarkdown(brief), handIn: renderCourseMarkdown(handIn), rubric: rubric.map((r) => ({ id: fnv(r.text), points: r.points, text: renderCourseInline(r.text) })) } };
}

export async function buildCourses({ planDir, outDir }) {
  const catalog = await loadCatalog(planDir);
  const lock = await readJson(join(planDir, 'courses/sources.lock.json'), {});
  const root = join(outDir, 'content/courses');
  const write = async (rel, data) => { await mkdir(join(root, rel, '..'), { recursive: true }); await writeFile(join(root, rel), JSON.stringify(data)); };
  const cards = [], search = [], summary = [], allProblems = [], lessons = new Map();

  for (const course of catalog.courses) {
    const entry = { id: course.id, title: course.title, level: course.level, summary: course.summary, state: course.state, prerequisites: course.prerequisites, repo: course.repo, license: course.license, sections: 0, tasks: 0, quizQuestions: 0 };
    summary.push(entry);
    if (course.state !== 'ready') continue;
    const locked = lock[course.id];
    if (!locked) throw new Error(`${course.id}: no entry in courses/sources.lock.json (run npm run sync:courses)`);
    Object.assign(entry, { commit: locked.commit, date: locked.date });
    const blob = `https://github.com/${course.repo}/blob/${locked.commit}/`;
    const dir = join(planDir, 'courses', course.id);
    const source = await readJson(join(dir, 'source/index.json'), { sections: [] });
    const tasks = await readJson(join(dir, 'tasks/index.json'), { tasks: [] });
    const index = { sections: [], tasks: tasks.tasks.map((t) => ({ id: t.id, title: t.title })) };
    const problems = [];
    // No licence, no copy: whatever text lies in the plan repo, none of it is published.
    const open = course.license === null;
    const upstream = async (rel) => {
      const md = (await readText(join(dir, rel))) ?? '';
      if (open && md.trim()) problems.push(`${rel}: the course has no licence, so it may not carry source text`);
      return open ? '' : md;
    };

    for (const s of source.sections) {
      lessons.set(`${course.id}/${s.id}`, s.title);
      const md = await upstream(`source/${s.id}.md`);
      const noteText = await readText(join(dir, 'study', `${s.id}.md`));
      const study = noteText ? parseStudy(noteText) : null;
      const sourceHtml = renderCourseMarkdown(md, { baseUrl: blob });
      const lessonHtml = study ? renderCourseMarkdown(study.lesson) : '';
      const exampleHtml = study ? renderCourseMarkdown(study.example) : '';
      const noteStale = study ? isStale(study, s) : false;
      const sectionCards = (study?.cards ?? []).map((c, i) => ({ id: `c-${course.id}-${s.id}-${i + 1}`, front: renderCourseInline(c.front), back: renderCourseInline(c.back) }));
      const quiz = (study?.quiz ?? []).map((q, i) => ({ id: `${course.id}/${s.id}#${i + 1}`, q: renderCourseInline(q.q), options: q.options.map((o) => renderCourseInline(o)), answer: q.answer }));
      await write(`${course.id}/s/${s.id}.json`, { id: s.id, title: s.title, hash: s.hash, lessonHtml, exampleHtml, sourceHtml, noteStale, cards: sectionCards, quiz, sourceUrl: blob + s.files[0], files: s.files.map((f) => ({ path: f, url: blob + f })) });
      const read = md || `${study?.lesson ?? ''} ${study?.example ?? ''}`;
      index.sections.push({ id: s.id, title: s.title, minutes: Math.max(1, Math.round(words(read) / 200)), hash: s.hash, hasNote: !!study, noteStale });
      for (const c of sectionCards) cards.push({ id: c.id, kind: 'question', course: course.id, section: s.id, front: c.front, back: c.back });
      entry.quizQuestions += quiz.length;
      search.push({ course: course.id, courseTitle: course.title, section: s.id, id: '', title: s.title, text: plain(`${lessonHtml} ${exampleHtml} ${sourceHtml}`).slice(0, 4000) });
    }

    for (const t of tasks.tasks) {
      const md = await upstream(`tasks/${t.id}.md`);
      const baseUrl = blob + t.file.replace(/[^/]*$/, '');
      const text = await readText(join(dir, 'guide', `${t.id}.md`));
      let guide = null;
      if (text !== null) {
        const g = parseGuide(text);
        problems.push(...guideProblems(g, t.id).map((p) => `guide/${t.id}.md: ${p}`));
        guide = { minutes: g.minutes, needs: g.needs, html: renderCourseMarkdown(g.body, { baseUrl }) };
      }
      await write(`${course.id}/t/${t.id}.json`, { id: t.id, title: t.title, html: renderCourseMarkdown(md, { baseUrl }), url: blob + t.file, guide });
    }
    for (const f of await readdir(join(dir, 'guide')).catch(() => [])) {
      if (f.endsWith('.md') && !tasks.tasks.some((t) => `${t.id}.md` === f)) problems.push(`guide/${f}: there is no task with this id`);
    }

    await write(`${course.id}/exam.json`, examData(course.id, await readText(join(dir, 'exam/bank.md')), await readText(join(dir, 'exam/practical.md')), problems));
    entry.sections = index.sections.length;
    entry.tasks = index.tasks.length;
    await write(`${course.id}/index.json`, { ...index, ...(problems.length ? { problems } : {}) });
    allProblems.push(...problems.map((p) => `${course.id}: ${p}`));
  }
  await write('catalog.json', { courses: summary });

  // the short explanations and the videos: optional, and their problems are kept in the file so that validate sees them
  const ideas = buildIdeas((await readText(join(planDir, 'courses/ideas.md'))) ?? '', lessons);
  const videos = buildVideos(await readJson(join(planDir, 'courses/videos.json'), { courses: {} }), summary, lessons);
  search.unshift(...ideas.search);
  for (const [name, built] of [['ideas.json', ideas], ['videos.json', videos]]) {
    await write(name, { ...built.data, ...(built.problems.length ? { problems: built.problems } : {}) });
    allProblems.push(...built.problems);
  }
  return { cards, search, problems: allProblems };
}
