// Builds content/courses/** from the plan repo's courses/ folder: the catalog, one index per course,
// one page per section and per exercise. Returns the review cards and search entries to merge into the app's own.
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { loadCatalog } from './catalog.mjs';
import { parseStudy, isStale } from './study.mjs';
import { renderCourseMarkdown } from './render.mjs';

const readJson = (p, fallback) => readFile(p, 'utf8').then(JSON.parse, () => fallback);
const readText = (p) => readFile(p, 'utf8').catch(() => null);
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const words = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0);

export async function buildCourses({ planDir, outDir }) {
  const catalog = await loadCatalog(planDir);
  const lock = await readJson(join(planDir, 'courses/sources.lock.json'), {});
  const root = join(outDir, 'content/courses');
  const write = async (rel, data) => { await mkdir(join(root, rel, '..'), { recursive: true }); await writeFile(join(root, rel), JSON.stringify(data)); };
  const cards = [], search = [], summary = [];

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

    for (const s of source.sections) {
      const md = (await readText(join(dir, 'source', `${s.id}.md`))) ?? '';
      const noteText = await readText(join(dir, 'study', `${s.id}.md`));
      const study = noteText ? parseStudy(noteText) : null;
      const sourceHtml = renderCourseMarkdown(md, { baseUrl: blob });
      const lessonHtml = study ? renderCourseMarkdown(study.lesson) : '';
      const noteStale = study ? isStale(study, s) : false;
      const sectionCards = (study?.cards ?? []).map((c, i) => ({ id: `c-${course.id}-${s.id}-${i + 1}`, front: c.front, back: c.back }));
      const quiz = (study?.quiz ?? []).map((q, i) => ({ id: `${course.id}/${s.id}#${i + 1}`, q: q.q, options: q.options, answer: q.answer }));
      await write(`${course.id}/s/${s.id}.json`, { id: s.id, title: s.title, hash: s.hash, lessonHtml, sourceHtml, noteStale, cards: sectionCards, quiz, sourceUrl: blob + s.files[0], files: s.files.map((f) => ({ path: f, url: blob + f })) });
      index.sections.push({ id: s.id, title: s.title, minutes: Math.max(1, Math.round(words(md) / 200)), hash: s.hash, hasNote: !!study, noteStale });
      for (const c of sectionCards) cards.push({ id: c.id, kind: 'question', course: course.id, section: s.id, front: c.front, back: c.back });
      entry.quizQuestions += quiz.length;
      search.push({ course: course.id, courseTitle: course.title, section: s.id, id: '', title: s.title, text: plain(`${lessonHtml} ${sourceHtml}`).slice(0, 4000) });
    }
    for (const t of tasks.tasks) {
      const md = (await readText(join(dir, 'tasks', `${t.id}.md`))) ?? '';
      await write(`${course.id}/t/${t.id}.json`, { id: t.id, title: t.title, html: renderCourseMarkdown(md, { baseUrl: blob + t.file.replace(/[^/]*$/, '') }), url: blob + t.file });
    }
    entry.sections = index.sections.length;
    entry.tasks = index.tasks.length;
    await write(`${course.id}/index.json`, index);
  }
  await write('catalog.json', { courses: summary });
  return { cards, search };
}
