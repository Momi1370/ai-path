// Fetches a source repository and writes its sections and exercises into the plan repo (courses/<id>/...),
// with a lock file that records the commit and a hash of every section, so a change shows up as a diff.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { access, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { extractSections, extractTasks } from './extract/index.mjs';

const run = promisify(execFile);
const git = (cwd, ...args) => run('git', args, { cwd }).then((r) => r.stdout.trim());
const exists = (p) => access(p).then(() => true, () => false);

// Shallow clone, or fetch and reset when the repository is already cached. Files are only read afterwards, never run.
export async function fetchRepo(repo, cacheDir, { base = 'https://github.com/' } = {}) {
  const dir = join(cacheDir, repo.split('/').pop());
  await mkdir(cacheDir, { recursive: true });
  if (await exists(join(dir, '.git'))) {
    await git(dir, 'fetch', '--depth', '1', 'origin', 'HEAD');
    await git(dir, 'reset', '--hard', 'FETCH_HEAD');
  } else {
    await git(cacheDir, 'clone', '--depth', '1', '--no-recurse-submodules', base + repo, dir);
  }
  const [commit, date] = (await git(dir, 'log', '-1', '--format=%H%n%cI')).split('\n');
  return { dir, commit, date };
}

const readJson = (p, fallback) => readFile(p, 'utf8').then(JSON.parse, () => fallback);
const front = (text, key) => new RegExp(`^${key}:\\s*(.*)$`, 'm').exec(text)?.[1]?.trim();

export async function syncCourse(course, repoDir, info, planDir) {
  const sections = await extractSections(repoDir, course);
  const tasks = course.options?.tasks ? await extractTasks(repoDir, course) : [];
  const lockPath = join(planDir, 'courses/sources.lock.json');
  const lock = await readJson(lockPath, {});
  const before = lock[course.id]?.sections ?? {};
  const now = Object.fromEntries(sections.map((s) => [s.id, s.hash]));
  const report = {
    added: sections.filter((s) => !(s.id in before)).map((s) => s.id),
    changed: sections.filter((s) => s.id in before && before[s.id] !== s.hash).map((s) => s.id),
    removed: Object.keys(before).filter((id) => !(id in now)),
    staleNotes: [],
  };

  const base = join(planDir, 'courses', course.id);
  await mkdir(join(base, 'source'), { recursive: true });
  await mkdir(join(base, 'tasks'), { recursive: true });
  for (const id of report.removed) await rm(join(base, 'source', `${id}.md`), { force: true });
  for (const s of sections) await writeFile(join(base, 'source', `${s.id}.md`), s.markdown + '\n');
  await writeFile(join(base, 'source/index.json'), JSON.stringify({ sections: sections.map(({ id, title, order, files, hash }) => ({ id, title, order, files, hash })) }, null, 2) + '\n');
  const oldTasks = Object.keys(lock[course.id]?.tasks ?? {});
  for (const id of oldTasks.filter((id) => !tasks.some((t) => t.id === id))) await rm(join(base, 'tasks', `${id}.md`), { force: true });
  for (const t of tasks) await writeFile(join(base, 'tasks', `${t.id}.md`), t.markdown + '\n');
  await writeFile(join(base, 'tasks/index.json'), JSON.stringify({ tasks: tasks.map(({ id, title, file, hash }) => ({ id, title, file, hash })) }, null, 2) + '\n');

  // a study note is out of date when its source hash differs, or when its section is gone
  const studyDir = join(base, 'study');
  for (const f of (await exists(studyDir)) ? await readdir(studyDir) : []) {
    if (!f.endsWith('.md')) continue;
    const text = await readFile(join(studyDir, f), 'utf8');
    const id = front(text, 'section') ?? f.replace(/\.md$/, '');
    if (now[id] !== front(text, 'source_hash')) report.staleNotes.push(id);
  }

  lock[course.id] = { repo: course.repo, commit: info.commit, date: info.date, sections: now, tasks: Object.fromEntries(tasks.map((t) => [t.id, t.hash])) };
  await writeFile(lockPath, JSON.stringify(lock, null, 2) + '\n');
  return report;
}
