// npm run workbook -- <course-id>
// Makes a printable A4 PDF of one ready course in workbooks/, straight from the plan repo's courses/ folder.
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildCourses } from './courses/build.mjs';
import { workbookHtml } from './courses/workbook.mjs';
import { launch } from './browser.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

export async function courseWorkbook(planDir, id) {
  const out = await mkdtemp(join(tmpdir(), 'workbook-'));
  try {
    await buildCourses({ planDir, outDir: out });
    const read = async (path) => JSON.parse(await readFile(join(out, 'content/courses', path), 'utf8'));
    const course = (await read('catalog.json')).courses.find((c) => c.id === id);
    if (course?.state !== 'ready') throw new Error(`${id} is not a ready course in courses/catalog.json`);
    const index = await read(`${id}/index.json`);
    return workbookHtml({
      course,
      sections: await Promise.all(index.sections.map((s) => read(`${id}/s/${s.id}.json`))),
      tasks: await Promise.all(index.tasks.map((t) => read(`${id}/t/${t.id}.json`))),
      practical: (await read(`${id}/exam.json`)).practical,
    });
  } finally {
    await rm(out, { recursive: true, force: true });
  }
}

export async function printPdf(html, file) {
  const dir = await mkdtemp(join(tmpdir(), 'workbook-'));
  const page = join(dir, 'workbook.html');
  await writeFile(page, html);
  const browser = await launch({ width: 794, height: 1123 });
  try {
    await browser.goto(pathToFileURL(page).href);
    if (!(await browser.waitFor('document.readyState === "complete" && !!document.getElementById("answers")'))) throw new Error('the workbook page did not load');
    await browser.pdf(file);
  } finally {
    await browser.close();
    await rm(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const id = process.argv[2];
  if (!id) { console.error('Usage: npm run workbook -- <course-id>'); process.exit(1); }
  const html = await courseWorkbook(join(root, '..', 'AI-Engineering-Plan-2026-27'), id);
  await mkdir(join(root, 'workbooks'), { recursive: true });
  const file = join(root, 'workbooks', `${id}.pdf`);
  await printPdf(html, file);
  console.log(file);
}
