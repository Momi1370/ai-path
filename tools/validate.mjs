// Checks the generated content: `npm run validate`. Also used by test/content.test.mjs.
import { readFile, access } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bankProblems, practicalProblems, combinesOptions } from './courses/exam.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const json = async (p) => JSON.parse(await readFile(root + p, 'utf8'));

// Course content: content/courses/**. Unless `strict` is false, every section needs a current study note.
export async function validateCourses(base = root, { strict = true } = {}) {
  const problems = [];
  const cat = await json2(base, 'content/courses/catalog.json');
  if (!cat) return problems;
  const ids = new Set(cat.courses.map((c) => c.id));
  for (const f of ['ideas.json', 'videos.json']) problems.push(...((await json2(base, `content/courses/${f}`))?.problems ?? []));
  for (const c of cat.courses) {
    for (const p of c.prerequisites) if (!ids.has(p)) problems.push(`${c.id}: unknown prerequisite ${p}`);
    if (c.state !== 'ready') continue;
    // license: null is a statement (the source has none); a missing or empty one is a mistake
    const open = c.license === null;
    for (const k of ['commit', 'date', 'license', 'repo']) if (!c[k] && !(k === 'license' && open)) problems.push(`${c.id}: no ${k} for the attribution`);
    const index = await json2(base, `content/courses/${c.id}/index.json`);
    if (!index?.sections.length) { problems.push(`${c.id}: no sections`); continue; }
    problems.push(...(index.problems ?? []).map((p) => `${c.id}: ${p}`));
    const exam = await json2(base, `content/courses/${c.id}/exam.json`);
    if (!exam) problems.push(`${c.id}: no exam.json (run npm run build)`);
    const { bank = null, practical = null } = exam ?? {};
    if (bank) problems.push(...bankProblems(bank, index.sections.map((s) => s.id)).map((p) => `${c.id}: ${p}`));
    if (practical) problems.push(...practicalProblems(practical).map((p) => `${c.id}: ${p}`));
    if (/\[verify\]/.test(JSON.stringify(exam))) problems.push(`${c.id}/exam: contains [verify]`);

    const pages = await Promise.all(index.tasks.map((t) => json2(base, `content/courses/${c.id}/t/${t.id}.json`)));
    // a course in the job-ready format (or one that shows no source text) has our own guide for every task
    const guided = open || bank || practical || pages.some((page) => page?.guide);
    index.tasks.forEach((t, i) => {
      const name = `${c.id}/${t.id}`, page = pages[i];
      if (!page) return problems.push(`${name}: no exercise page`);
      if (open && page.html.trim()) problems.push(`${name}: the course has no licence, so it may not carry source text`);
      if (!open && !page.html) problems.push(`${name}: exercise page is empty`);
      if (guided && !page.guide?.html.trim()) problems.push(`${name}: no lab guide`);
      if (/\[verify\]/.test(JSON.stringify(page))) problems.push(`${name}: contains [verify]`);
    });

    for (const sec of index.sections) {
      const name = `${c.id}/${sec.id}`;
      const page = await json2(base, `content/courses/${c.id}/s/${sec.id}.json`);
      if (!page) { problems.push(`${name}: no section page`); continue; }
      if (open && page.sourceHtml.trim()) problems.push(`${name}: the course has no licence, so it may not carry source text`);
      if (!open && !page.sourceHtml.trim()) { problems.push(`${name}: source text is empty`); continue; }
      if (/\[verify\]/.test(JSON.stringify(page))) problems.push(`${name}: contains [verify]`);
      if (/\bTODO\b/.test(page.lessonHtml + page.exampleHtml + page.sourceHtml)) problems.push(`${name}: contains TODO`);
      if (!sec.hasNote) { if (strict) problems.push(`${name} has no study note`); continue; }
      if (strict && sec.noteStale) problems.push(`${name}: the study note is out of date`);
      const w = plainWords(page.lessonHtml);
      if (w < 150 || w > 400) problems.push(`${name}: lesson has ${w} words (needs 150 to 400)`);
      if (page.cards.length < 3 || page.cards.length > 6) problems.push(`${name}: ${page.cards.length} cards (needs 3 to 6)`);
      if (page.quiz.length !== 3) problems.push(`${name}: ${page.quiz.length} quiz questions (needs 3)`);
      for (const q of page.quiz) {
        if (q.options.length < 3 || !(q.answer >= 0 && q.answer < q.options.length)) problems.push(`${name}: quiz question ${q.id} has a bad answer or too few options`);
        if (q.options.some(combinesOptions)) problems.push(`${name}: quiz question ${q.id} has an option that points at other options`);
      }
    }
  }
  return problems;
}
const json2 = (base, p) => readFile(base + p, 'utf8').then(JSON.parse, () => null);
const plainWords = (html) => html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;

export async function validate() {
  const problems = [];
  const toc = await json('content/toc.json'), cards = await json('content/cards.json'), videos = await json('content/videos.json');
  const week = await json('content/week.json'), pre = await json('content/precache.json'), search = await json('content/search.json');
  const chapters = toc.parts.flatMap((p) => p.chapters);
  if (chapters.length < 18) problems.push(`only ${chapters.length} chapters`);
  const ids = new Set();
  for (const c of cards) {
    if (ids.has(c.id)) problems.push(`duplicate card id ${c.id}`);
    ids.add(c.id);
    if (!c.front?.trim() || !c.back?.trim()) problems.push(`card ${c.id} has an empty side`);
    if (c.ch && !chapters.some((x) => x.n === c.ch)) problems.push(`card ${c.id} points at missing chapter ${c.ch}`);
  }
  for (const k of ['question', 'term', 'formula']) if (!cards.some((c) => c.kind === k)) problems.push(`no ${k} cards`);
  for (const ch of chapters) {
    const data = await json(`content/chapters/ch-${ch.n}.json`);
    if (!data.html.includes('Check yourself')) problems.push(`chapter ${ch.n} has no Check yourself`);
    for (const m of data.html.matchAll(/<img src="([^"]+)"/g)) await access(root + m[1]).catch(() => problems.push(`chapter ${ch.n}: missing image ${m[1]}`));
    for (const m of data.html.matchAll(/href="#\/notes\/(ch-\d+)/g)) if (!chapters.some((x) => `ch-${x.n}` === m[1])) problems.push(`chapter ${ch.n}: link to missing ${m[1]}`);
  }
  for (const v of videos.videos) if (!/^[\w-]{11}$/.test(v.id ?? '')) problems.push(`video ${v.n} has a bad id`);
  // the sessions book: every video in a session has a text page, and every page belongs to a session
  const weeks = await json('content/weeks.json'), vnotes = await json('content/vnotes.json');
  const inSessions = new Set();
  for (const s of weeks.sessions) for (const e of s.videos) {
    if (inSessions.has(e.id)) problems.push(`session ${s.n}: video ${e.id} is listed twice`);
    inSessions.add(e.id);
    if (e.missing || !vnotes[e.id]) problems.push(`session ${s.n}: video ${e.id} has no text page`);
  }
  for (const [id, note] of Object.entries(vnotes)) {
    if (!inSessions.has(id)) problems.push(`text page ${id} is in no session`);
    if (!note.title || !note.html?.trim()) problems.push(`text page ${id} is empty`);
    for (const n of note.chapters) if (!chapters.some((x) => x.n === n)) problems.push(`text page ${id} points at missing chapter ${n}`);
  }
  for (const d of week.days) {
    const tasks = [...d.html.matchAll(/data-task="([^"]+)"/g)].map((m) => m[1]);
    if (new Set(tasks).size !== tasks.length) problems.push(`${d.label}: duplicate task ids`);
    for (const m of d.html.matchAll(/#\/watch\/([\w-]{11})/g)) if (!videos.videos.some((v) => v.id === m[1])) problems.push(`${d.label}: video ${m[1]} is not in the video list`);
  }
  problems.push(...(await validateCourses(root)));
  for (const f of pre.files) await access(root + f).catch(() => problems.push(`precache lists a missing file ${f}`));
  if (!search.length) problems.push('empty search index');
  // read-aloud audio: only chapters whose text still matches may be listed, and every file must exist
  const manifest = await json('audio/manifest.json').catch(() => null);
  if (manifest) {
    for (const [n, entry] of Object.entries(manifest.chapters)) {
      const chapter = await json(`content/chapters/ch-${n}.json`).catch(() => null);
      if (!chapter) { problems.push(`audio for missing chapter ${n}`); continue; }
      if (chapter.speechHash !== entry.hash) problems.push(`chapter ${n}: audio is for older text (run tools/tts/generate.py and manifest.mjs)`);
      const script = await json(`tools/tts/scripts/ch-${n}.json`);
      for (const v of Object.keys(entry.voices)) {
        await access(`${root}audio/${v}/ch-${n}.${entry.hash}.mp3`).catch(() => problems.push(`missing audio/${v}/ch-${n}.${entry.hash}.mp3`));
        const t = await json(`audio/${v}/ch-${n}.${entry.hash}.json`).catch(() => null);
        if (!t) { problems.push(`missing timings for ${v} chapter ${n}`); continue; }
        if (t.s.length !== script.sentences.length) problems.push(`${v} chapter ${n}: ${t.s.length} timed sentences, ${script.sentences.length} in the script`);
        t.s.forEach(([a, b, ws], i) => { if (!(a <= b) || ws.length !== script.sentences[i]?.w || ws.some((x, k) => x < a - 0.01 || x > b + 0.01 || (k && x < ws[k - 1]))) problems.push(`${v} chapter ${n} sentence ${i}: bad timings`); });
      }
    }
  }
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = await validate();
  console.log(problems.length ? problems.join('\n') : 'Content OK');
  process.exit(problems.length ? 1 : 0);
}
