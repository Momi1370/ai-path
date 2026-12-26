// A temporary plan repo with one ready course in the job-ready format, for the build, validate and workbook tests.
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const words = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
const quiz = (s) => [1, 2, 3].map((n) => `${n}. Quiz ${s} ${n}?\n   - a) One\n   - b) Two\n   - c) Three\n   Answer: b`).join('\n\n');
export const note = (s, hash = `h-${s}`) => `---\nsection: ${s}\nsource_hash: ${hash}\n---\n\n## Lesson\n\nLesson of ${s}. ${words(200)}\n\n## Example\n\nIn the course's example a run of ${s} takes \`3\` steps.\n\n## Cards\n\n- What is A? :: Thing A.\n- What is \`<b>\`? :: A tag.\n- What is C? :: Thing C.\n\n## Quiz\n\n${quiz(s)}\n`;
export const bank = (n = 30) => Array.from({ length: n }, (_, i) => `${i + 1}. BANKQUESTION ${i + 1} with \`code\`?\n   Section: s${(i % 2) + 1}\n   - a) First ${i}\n   - b) Second ${i}\n   - c) Third ${i}\n   - d) Fourth ${i}\n   Answer: c\n   Why: BANKWHY ${i + 1}.\n`).join('\n');
export const practical = `---\ntitle: Build a checker\nminutes: 120\npass: 70\ncv_line: Built a checker and measured it: {result}.\n---\n\n## Brief\n\nBuild the checker.\n\n## Hand in\n\n- A public repository\n\n## Rubric\n\n- [60] The repository has a README\n- [40] The result is measured\n`;
export const guide = (task) => `---\ntask: ${task}\nminutes: 45\nneeds: laptop, uv\n---\n\n## Goal\n\nOUR GUIDE for ${task}. See [the code](main.py).\n\n## Before you start\n\nInstall uv.\n\n## Steps\n\n1. Run it.\n\n## Done when\n\nIt runs.\n\n## Keep as proof\n\nThe log.\n`;

// files: extra or replaced files, path -> text (null removes one)
export async function fixture({ license = 'MIT', files = {}, sourceText } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'jobready-'));
  const open = license !== null;
  const all = {
    'courses/catalog.json': JSON.stringify({ courses: [{ id: 'one', title: 'Course One', level: 'mid', summary: 'Summary.', state: 'ready', prerequisites: [], repo: 'datamindedacademy/one', license, extractor: open ? 'outline-cards' : 'linked' }] }),
    'courses/sources.lock.json': JSON.stringify({ one: { commit: 'a'.repeat(40), date: '2026-12-01T00:00:00+01:00' } }),
    'courses/one/source/index.json': JSON.stringify({ sections: [1, 2].map((n) => ({ id: `s${n}`, title: `Section ${n}`, order: n - 1, files: [`docs/${n}.md`], hash: `h-s${n}` })) }),
    'courses/one/source/s1.md': sourceText ?? (open ? 'UPSTREAM section one.' : ''),
    'courses/one/source/s2.md': sourceText ?? (open ? 'UPSTREAM section two.' : ''),
    'courses/one/tasks/index.json': JSON.stringify({ tasks: [{ id: 't1', title: 'Lab one', file: 'lab/one/README.md', hash: 'x' }] }),
    'courses/one/tasks/t1.md': sourceText ?? (open ? '# Lab one\n\nUPSTREAM task.' : ''),
    'courses/one/study/s1.md': note('s1'),
    'courses/one/study/s2.md': note('s2'),
    'courses/one/exam/bank.md': bank(),
    'courses/one/exam/practical.md': practical,
    'courses/one/guide/t1.md': guide('t1'),
    ...files,
  };
  for (const [path, text] of Object.entries(all)) {
    if (text === null) continue;
    await mkdir(join(dir, path, '..'), { recursive: true });
    await writeFile(join(dir, path), text);
  }
  return dir;
}

export const outDir = () => mkdtemp(join(tmpdir(), 'out-'));
export const readCourse = async (out, path) => JSON.parse(await readFile(join(out, 'content/courses', path), 'utf8'));
