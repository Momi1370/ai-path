// Repositories without a licence: nothing is copied. The section only records which files it is about
// (options.sections = [{ title, files }]) and a hash of them, so a change upstream still marks the note as old.
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { sectionHash } from '../clean.mjs';
import { slugify } from './outline-cards.mjs';

export async function extractLinked(repoDir, course) {
  const root = resolve(repoDir);
  return Promise.all((course.options?.sections ?? []).map(async (d, order) => {
    const texts = await Promise.all(d.files.map((f) => {
      const abs = resolve(root, f);
      if (!abs.startsWith(root + sep)) throw new Error(`${course.id}: file ${f} is outside the repository`);
      return readFile(abs, 'utf8');
    }));
    return { id: slugify(d.title), title: d.title, order, files: d.files, markdown: '', hash: sectionHash(texts.join('\n')) };
  }));
}
