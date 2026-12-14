// npm run sync:courses [course-id]
// Fetches the source repositories of the ready courses and writes their sections into the plan repo.
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCatalog } from './courses/catalog.mjs';
import { fetchRepo, syncCourse } from './courses/sync.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const planDir = join(root, '..', 'AI-Engineering-Plan-2026-27');
const cacheDir = join(root, '..', 'course-sources');
const only = process.argv[2];

const catalog = await loadCatalog(planDir);
for (const course of catalog.courses.filter((c) => c.state === 'ready' && (!only || c.id === only))) {
  const info = await fetchRepo(course.repo, cacheDir);
  const report = await syncCourse(course, info.dir, info, planDir);
  const list = (label, ids) => (ids.length ? ` ${label}: ${ids.join(', ')}` : '');
  console.log(`${course.id} @ ${info.commit.slice(0, 7)} (${info.date.slice(0, 10)}):`
    + ` ${report.added.length} added, ${report.changed.length} changed, ${report.removed.length} removed.`
    + list('changed', report.changed) + list('removed', report.removed) + list('notes out of date', report.staleNotes));
}
