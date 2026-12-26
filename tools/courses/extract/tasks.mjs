// Exercises: the catalog lists the README of each lab or exercise (options.tasks = [{ id, title, file }]).
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { cleanMarkdown, sectionHash } from '../clean.mjs';

export async function extractTaskFiles(repoDir, course) {
  const root = resolve(repoDir);
  const tasks = [];
  for (const t of course.options?.tasks ?? []) {
    const abs = resolve(root, t.file);
    if (!abs.startsWith(root + sep)) throw new Error(`${course.id}: task file ${t.file} is outside the repository`);
    let text;
    try { text = await readFile(abs, 'utf8'); } catch { throw new Error(`${course.id}: task file ${t.file} is not in the repository any more`); }
    const markdown = cleanMarkdown(text, { dropTodo: false, folds: true });
    // no licence, no copy: the app shows our own guide and a link instead
    tasks.push({ id: t.id, title: t.title, file: t.file, markdown: course.license === null ? '' : markdown, hash: sectionHash(markdown) });
  }
  return tasks;
}
