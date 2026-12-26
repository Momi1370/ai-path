// Opens every screen in headless Chrome (360 px wide) and checks it rendered without errors.
// Usage: npm run smoke   (starts its own server; needs Google Chrome, or set CHROME=/path/to/chrome)
// SHOTS=/some/dir npm run smoke   also saves a screenshot of each screen.
// SMOKE_ONLY=regex npm run smoke  runs only the checks whose name matches.
import { readFile } from 'node:fs/promises';
import { launch } from './browser.mjs';
import { serve } from './serve.mjs';

// which courses there are decides which of the newer screens can be checked
const built = (path) => readFile(new URL(`../content/courses/${path}`, import.meta.url), 'utf8').then(JSON.parse);
const courses = (await built('catalog.json')).courses;
const coming = courses.find((c) => c.state !== 'ready');
const ready = await Promise.all(courses.filter((c) => c.state === 'ready').map(async (c) => ({ ...c, exam: await built(`${c.id}/exam.json`), index: await built(`${c.id}/index.json`) })));
const banked = ready.find((c) => c.exam.bank?.length);
const practised = ready.find((c) => c.exam.practical);
const unlicensed = ready.find((c) => c.license === null);
const skipped = (what) => console.log(`- skipped: ${what} (no such course in the content yet)`);

const server = await serve(0);
const base = `http://127.0.0.1:${server.address().port}`;
const b = await launch({ width: 360, height: 800, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const shots = process.env.SHOTS;
let failed = 0;

async function check(name, hash, route, expectText, extra) {
  if (process.env.SMOKE_ONLY && !new RegExp(process.env.SMOKE_ONLY).test(name)) return;
  const before = b.errors.length;
  await b.evaluate('delete document.body?.dataset.ready').catch(() => {});
  await b.goto(`${base}/index.html${hash}`);
  const problems = [];
  if (!(await b.waitFor(`document.body.dataset.ready === ${JSON.stringify(route)}`, 15000))) problems.push('screen did not finish rendering');
  await new Promise((r) => setTimeout(r, 250));
  if (extra) await extra(b, problems);
  const text = await b.text().catch(() => '');
  if (text.includes('Could not load this page')) problems.push('screen showed the error panel');
  if (/(^|\s)(null|undefined)(\s|$)/.test(text)) problems.push('page prints the word null or undefined');
  if (expectText && !text.toLowerCase().includes(expectText.toLowerCase())) problems.push(`missing text "${expectText}"`);
  if (await b.evaluate('document.documentElement.scrollWidth > innerWidth + 1').catch(() => false)) problems.push('page scrolls sideways');
  problems.push(...b.errors.slice(before));
  if (shots) await b.screenshot(`${shots}/${name}.png`);
  if (problems.length) failed++;
  console.log(`${problems.length ? '✗' : '✓'} ${hash || '(start)'}${problems.map((p) => `\n   - ${p}`).join('')}`);
}

const continueCard = (course) => async (br, p) => {
  const href = JSON.stringify(`#/courses/${course.id}/${course.index.sections[0].id}`);
  if (!(await br.evaluate(`document.querySelector(".hero h2")?.textContent === ${JSON.stringify(course.title)} && document.querySelector(".hero a.btn.primary")?.getAttribute("href") === ${href}`))) p.push(`Today does not lead with the next lesson of ${course.title}`);
  if (!(await br.evaluate('document.querySelectorAll(".track i").length === ' + ready.length))) p.push('the track does not show every course');
};

try {
  await check('today', '#/today', 'today', 'Your track');
  await check('today-videos', '?o=20#/today', 'today', 'Machine learning sessions', async (br, p) => {
    if (!(await br.evaluate('[...document.querySelectorAll("a.vrow")].some((a) => /Matrix multiplication as composition/.test(a.textContent) && a.getAttribute("href").startsWith("#/watch/"))'))) p.push('Today lists no video link');
    if (!(await br.evaluate('[...document.querySelectorAll("a.vrow")].some((a) => /^https:/.test(a.getAttribute("href")))'))) p.push('Today has no link to the course page');
  });
  await check('watch', '#/watch', 'watch', 'videos watched', async (br, p) => {
    if (!(await br.evaluate(`document.querySelectorAll("details.session").length === ${ready.length} && document.querySelector("details.session").open`))) p.push('Watch does not list the videos of every course, with the current one open');
  });
  await check('course-video', '#/watch/1a1VXDdIyrk', 'watch', 'Read the lesson', async (br, p) => {
    if (!(await br.evaluate('!!document.querySelector("iframe.player")'))) p.push('no player');
    if (!(await br.evaluate('[...document.querySelectorAll("a.btn")].some((a) => a.getAttribute("href") === "#/courses/agentic-ai-foundations/why-build-your-own-harness")'))) p.push('no link to the lesson');
  });
  await check('watch-one-course', '#/watch/dark-data-factory', 'watch', 'videos watched', async (br, p) => {
    if (!(await br.evaluate('[...document.querySelectorAll("details.session")].filter((d) => d.open).map((d) => d.querySelector("strong").textContent).join() === document.querySelectorAll("details.session strong")[5].textContent'))) p.push('the link from a course does not open its videos');
  });
  await check('video', '#/watch/Kdsp6soqA7o', 'watch', 'Mark as watched', async (br, p) => { if (!(await br.evaluate('!!document.querySelector("iframe.player")'))) p.push('no player'); });
  await check('sessions', '#/watch/sessions', 'watch', 'videos watched', async (br, p) => {
    if (!/Session 5/i.test(await br.text())) p.push('Session 5 is not listed');
    if (!(await br.evaluate('document.querySelectorAll("details.session").length >= 5'))) p.push('the sessions book is missing sessions');
    // open Session 4 and see its videos
    await br.evaluate('document.querySelectorAll("details.session")[3].open = true');
    if (!(await br.evaluate('[...document.querySelectorAll("details.session")[3].querySelectorAll("a.vrow")].some((a) => /ROC/.test(a.textContent))'))) p.push('Session 4 does not list the ROC video');
    // search the video pages
    await br.evaluate('(() => { const i = document.getElementById("vq"); i.value = "ROC"; i.dispatchEvent(new Event("input")); })()');
    if (!(await br.waitFor('[...document.querySelectorAll("a.card")].some((a) => /ROC and AUC/.test(a.textContent))', 5000))) p.push('searching "ROC" did not find the ROC video');
  });
  await check('video-text', '#/watch/4jRBRDbJemM', 'watch', 'Text version', async (br, p) => {
    if (!(await br.evaluate('!!document.querySelector("article.vtext") && /AUC/.test(document.querySelector("article.vtext").textContent)'))) p.push('the text page does not explain AUC');
    if (!(await br.evaluate('/Session 4/.test(document.body.textContent)'))) p.push('no session label');
  });
  await check('review', '#/review', 'review', 'Start');
  await check('notes', '#/notes', 'notes', 'Part A', async (br, p) => {
    if (!(await br.evaluate('document.querySelectorAll("a.lesson[href^=\'#/notes/i/\']").length >= 9'))) p.push('Notes does not list the key ideas');
    await br.evaluate('(() => { const i = document.getElementById("q"); i.value = "harness"; i.dispatchEvent(new Event("input")); })()');
    if (!(await br.waitFor('document.querySelector("a.card")?.getAttribute("href") === "#/notes/i/agents/harness"', 5000))) p.push('searching "harness" does not show its short explanation first');
    await br.evaluate('(() => { const i = document.getElementById("q"); i.value = ""; i.dispatchEvent(new Event("input")); })()');
  });
  await check('ideas', '#/notes/i/mcp', 'notes', 'USB-C', async (br, p) => {
    if (!(await br.evaluate('document.querySelectorAll(".idea").length >= 5 && [...document.querySelectorAll(".idea")].every((x) => x.querySelector(".example"))'))) p.push('an idea has no example');
  });
  await check('idea-jump', '#/notes/i/agents/harness', 'notes', 'Harness', async (br, p) => {
    if (!(await br.evaluate('Math.abs(document.getElementById("harness").getBoundingClientRect().top) < 60'))) p.push('the page does not open at the idea');
  });
  await check('chapter', '#/notes/ch-9', 'notes', 'Logistic regression', async (br, p) => {
    if (!(await br.evaluate('document.querySelectorAll("article math").length > 0'))) p.push('formula did not render');
    if (!(await br.evaluate('[...document.images].every((i) => i.complete && i.naturalWidth > 0)'))) p.push('an image did not load');
  });
  await check('chapter12', '#/notes/ch-12', 'notes', 'Measuring a model');
  await check('notes-sessions', '?o=21#/notes', 'notes', 'Session notes', async (br, p) => {
    if (!(await br.evaluate('document.querySelectorAll("details.session").length >= 5'))) p.push('Notes lists fewer than 5 sessions');
    await br.evaluate('document.querySelectorAll("details.session")[3].open = true');
    if (!(await br.evaluate('[...document.querySelectorAll("details.session")[3].querySelectorAll("a.vrow")].some((a) => /ROC/.test(a.textContent) && a.getAttribute("href") === "#/notes/v/4jRBRDbJemM")'))) p.push('Session 4 does not link the ROC note');
  });
  await check('note-video', '#/notes/v/4jRBRDbJemM', 'notes', 'Watch the video', async (br, p) => {
    if (!(await br.evaluate('/AUC/.test(document.querySelector("article.vtext")?.textContent ?? "")'))) p.push('the video note does not explain AUC');
  });
  await check('formulas', '#/notes/a', 'notes', 'Formula sheet');
  await check('glossary', '#/notes/e', 'notes', 'Glossary');
  await check('progress', '#/progress', 'progress', 'Cards by stage');
  await check('courses', '#/courses', 'courses', 'Agentic AI foundations', async (br, p) => {
    const t = await br.text();
    for (const w of ['Context engineering', 'APIs in plain words', 'Proof of work', ...(coming ? ['Coming soon'] : [])]) if (!t.includes(w)) p.push(`course map is missing "${w}"`);
    if (!(await br.evaluate('document.querySelector("a[href=\\"#/courses/agentic-ai-foundations\\"]")'))) p.push('no link to the first course');
    if (!(await br.evaluate('new Set([...document.querySelectorAll("nav.tabs a")].map((a) => a.offsetTop)).size === 1'))) p.push('the tab bar wraps onto two rows');
  });
  await check('course', '#/courses/agentic-ai-foundations', 'courses', 'Dataminded Academy', async (br, p) => {
    const t = await br.text();
    for (const w of ['A short history of AI', 'Lessons', 'Labs', 'laptop', 'MIT', 'Practical exam']) if (!t.includes(w)) p.push(`course page is missing "${w}"`);
    if (!(await br.evaluate('[...document.querySelectorAll("a")].some((a) => /^https:\\/\\/github\\.com\\/datamindedacademy\\/agentic-ai-foundations/.test(a.href))'))) p.push('no link to the source repository');
  });
  await check('course-section', '#/courses/agentic-ai-foundations/what-an-llm-is', 'courses', 'What an LLM is', async (br, p) => {
    const t = await br.text();
    for (const w of ['Lesson', 'Source', 'Mark as read']) if (!t.includes(w)) p.push(`section page is missing "${w}"`);
    await br.evaluate('[...document.querySelectorAll("button.chip")].find((b) => /Source/.test(b.textContent)).click()');
    if (!(await br.waitFor('/probabilit/i.test(document.querySelector("article.read")?.textContent ?? "")', 5000))) p.push('the Source view does not show the source text');
    if (!(await br.evaluate('!document.querySelector("article.read script, article.read img")'))) p.push('source text carries live markup');
  });
  await check('course-task', '#/courses/agentic-ai-foundations/task/lab-c03', 'courses', 'Add a tool', async (br, p) => {
    if (!/laptop/i.test(await br.text())) p.push('task page does not say it is for the laptop');
    if (!(await br.evaluate('[...document.querySelectorAll("details.answers")].some((d) => !d.open && /Solution/.test(d.textContent))'))) p.push('the solution is not folded');
  });
  await check('today-first-course', '?o=48#/today', 'today', 'Next lesson', continueCard(ready[0]));
  // Quizzes: click the first option every time. The result and the saved score are what matter, not the score itself.
  await check('course-check', '?o=33#/courses/agentic-ai-foundations/what-an-llm-is', 'courses', 'Lesson check', async (br, p) => {
    await br.evaluate('[...document.querySelectorAll("button")].find((b) => /Take the check/.test(b.textContent)).click()');
    for (let k = 0; k < 3; k++) {
      if (!(await br.waitFor(`/question ${k + 1} of 3/.test(document.body.textContent)`, 3000))) { p.push(`section check never showed question ${k + 1}`); return; }
      await br.evaluate('document.querySelector("button.quiz-opt").click()');
    }
    if (!(await br.waitFor('[...document.querySelectorAll("h2")].some((x) => /\\d of 3/.test(x.textContent))', 3000))) { p.push('section check shows no score'); return; }
    await br.evaluate('[...document.querySelectorAll("button")].find((b) => /^Done$/.test(b.textContent)).click()');
    if (!(await br.waitFor('/Last result: \\d of 3/.test(document.body.textContent)', 3000))) p.push('the section check result was not saved');
  });
  await check('course-exam', '?o=34#/courses/agentic-ai-foundations/exam', 'courses', 'Exam', async (br, p) => {
    for (let k = 0; k < 15; k++) {
      if (!(await br.waitFor(`/question ${k + 1} of 15/.test(document.body.textContent)`, 3000))) { p.push(`exam never showed question ${k + 1} of 15`); return; }
      await br.evaluate('document.querySelector("button.quiz-opt").click()');
    }
    if (!(await br.waitFor('/\\d+ of 15/.test(document.querySelector("h2")?.textContent ?? "")', 3000))) { p.push('exam shows no score'); return; }
    await br.evaluate('[...document.querySelectorAll("button")].find((b) => /^Done$/.test(b.textContent)).click()');
    if (!(await br.waitFor('/Best result: \\d+ of 15/.test(document.body.textContent)', 3000))) p.push('the exam result was not saved on the course page');
  });
  await check('review-course', '?o=35#/review', 'review', 'Review', async (br, p) => {
    if (!(await br.evaluate('!!document.querySelector("#source option[value=\\"agentic-ai-foundations\\"]")'))) { p.push('Review has no course filter'); return; }
    await br.evaluate('(() => { const s = document.getElementById("source"); s.value = "agentic-ai-foundations"; s.dispatchEvent(new Event("change")); })()');
    if (!(await br.waitFor('[...document.querySelectorAll("button.btn.primary")].some((b) => /Start \\d+ cards/.test(b.textContent))', 3000))) p.push('filtering Review by course offers no cards');
  });
  await check('course-missing', '#/courses/does-not-exist', 'courses', 'not found');
  if (coming) await check('course-coming', `#/courses/${coming.id}`, 'courses', 'coming soon'); else skipped('coming-soon page');
  await check('course-section-missing', '#/courses/agentic-ai-foundations/nope', 'courses', 'not found');

  await check('practical-none', '?o=40#/courses/agentic-ai-foundations/practical', 'courses', practised?.id === 'agentic-ai-foundations' ? 'Rubric' : 'no practical exam yet');
  await check('proof', '?o=41#/proof', 'proof', 'Proof of work', async (br, p) => {
    if (!(await br.evaluate('[...document.querySelectorAll("button")].some((b) => /Download proof page/.test(b.textContent) && b.disabled)'))) p.push('the download should wait for a complete entry');
    if (!(await br.evaluate('document.getElementById("proof-name").value === ""'))) p.push('the name field is not empty by default');
    if (!(await br.evaluate(`document.querySelectorAll(".card.proof").length === ${ready.length}`))) p.push('not one entry per ready course');
  });

  if (banked) {
    await check('bank-exam', `?o=42#/courses/${banked.id}/exam`, 'courses', 'Exam', async (br, p) => {
      for (let k = 0; k < 15; k++) {
        if (!(await br.waitFor(`/question ${k + 1} of 15/.test(document.body.textContent)`, 3000))) { p.push(`bank exam never showed question ${k + 1} of 15`); return; }
        await br.evaluate('document.querySelector("button.quiz-opt").click()');
      }
      if (!(await br.waitFor('document.querySelector(".score")', 3000))) { p.push('exam shows no score'); return; }
      if (!(await br.evaluate('[...document.querySelectorAll(".wrong")].every((w) => w.querySelector(".why") && w.querySelector("a.reread"))'))) p.push('a wrong answer has no Why or no link to reread');
      if (!(await br.evaluate(`!!JSON.parse(localStorage.getItem("aipath.v1")).courses.exams[${JSON.stringify(banked.id)}].bank`))) p.push('the bank result was not saved as soon as it showed');
      // reread a section, come back: the same result is still there
      const before = await br.text();
      if (await br.evaluate('!!document.querySelector("a.reread")')) {
        await br.evaluate('document.querySelector("a.reread").click()');
        await br.waitFor('/Mark/.test(document.body.textContent)');
        await br.evaluate('history.back()');
        if (!(await br.waitFor('document.querySelector(".score")', 5000))) p.push('the result was lost after rereading a section');
        else if ((await br.text()) !== before) p.push('the result changed after rereading a section');
      }
    });
  } else skipped('bank exam');

  if (practised) {
    await check('practical', `?o=43#/courses/${practised.id}/practical`, 'courses', 'Self-assessed', async (br, p) => {
      if (!(await br.evaluate('/0 \\/ 100/.test(document.querySelector(".total").textContent)'))) p.push('the running total does not start at 0');
      await br.evaluate('document.querySelectorAll("button.rubric").forEach((b) => b.click())');
      if (!(await br.evaluate('/100 \\/ 100/.test(document.querySelector(".total").textContent) && /Passed/.test(document.querySelector(".total").textContent)'))) p.push('ticking everything does not pass');
    });
    // the proof page, with the exam marked as passed (the draw is random, so it cannot be passed by clicking)
    await check('proof-complete', '?o=44#/proof', 'proof', 'Proof of work', async (br, p) => {
      const id = JSON.stringify(practised.id);
      await br.evaluate(`(() => { const s = JSON.parse(localStorage.getItem("aipath.v1")); const r = { best: 13, total: 15, passed: true }; s.courses.exams[${id}] = { ...r, at: "2026-12-26", bank: r }; localStorage.setItem("aipath.v1", JSON.stringify(s)); })()`);
      await br.evaluate('location.reload()');
      const card = `document.querySelector('.card.proof[data-course="${practised.id}"]')`;
      if (!(await br.waitFor(`${card}?.querySelector("textarea")`, 5000))) { p.push('no fields for the course'); return; }
      const type = (field, value) => br.evaluate(`(() => { const i = ${card}.querySelector('[data-field="${field}"]'); i.value = ${JSON.stringify(value)}; i.dispatchEvent(new Event("input")); })()`);
      await type('link', 'javascript:alert(1)');
      if (!(await br.evaluate(`/not a full http/.test(${card}.textContent)`))) p.push('a bad link is accepted');
      await type('link', 'https://github.com/example/project');
      await type('result', '<b>14 of 15</b> cases right');
      if (!(await br.evaluate(`/Complete/.test(${card}.querySelector(".pill").textContent) && ${card}.querySelector("textarea").value.includes("14 of 15")`))) p.push('the entry is not complete or the CV line lacks the result');
      // catch the file the button makes
      await br.evaluate('(() => { const make = URL.createObjectURL; URL.createObjectURL = (blob) => { blob.text().then((t) => { window.__file = t; }); return make(blob); }; HTMLAnchorElement.prototype.click = function () {}; [...document.querySelectorAll("button")].find((b) => /Download proof page/.test(b.textContent)).click(); })()');
      if (!(await br.waitFor('window.__file', 3000))) { p.push('no proof page was made'); return; }
      if (!(await br.evaluate('window.__file.includes("&lt;b&gt;14 of 15") && !window.__file.includes("<b>14") && window.__file.includes("Not affiliated with or certified by Dataminded.")'))) p.push('the proof page is not escaped or lacks the statement');
    });
  } else skipped('practical and complete proof entry');

  if (unlicensed) {
    await check('unlicensed-course', `?o=45#/courses/${unlicensed.id}`, 'courses', 'no licence', async (br, p) => {
      if (/MIT licence/.test(await br.text())) p.push('claims an MIT licence');
    });
    await check('unlicensed-section', `?o=46#/courses/${unlicensed.id}/${unlicensed.index.sections[0].id}`, 'courses', 'no licence', async (br, p) => {
      if (await br.evaluate('[...document.querySelectorAll("button.chip")].some((b) => /Source/.test(b.textContent))')) p.push('there is a Source tab');
      if (!(await br.evaluate('[...document.querySelectorAll("a")].some((a) => a.href.startsWith("https://github.com/datamindedacademy/"))'))) p.push('no link to the original files');
    });
  } else skipped('course without a licence');

  const guided = ready.find((c) => c.exam.practical && c.index.tasks.length);
  if (guided) await check('guide', `?o=47#/courses/${guided.id}/task/${guided.index.tasks[0].id}`, 'courses', 'Our guide'); else skipped('lab guide');

  // Read-aloud: press Listen, the voice plays and the sentence and word being read are highlighted and move on.
  await check('listen', '#/notes/ch-9', 'notes', 'Logistic regression', async (br, p) => {
    if (!(await br.click('Listen'))) { p.push('no Listen button'); return; }
    if (!(await br.waitFor('document.querySelector(".listen-bar") && !document.querySelector(".listen-bar").hidden', 4000))) { p.push('the player did not open'); return; }
    if (!(await br.waitFor('document.querySelectorAll(".sp-s").length > 0 && document.querySelector(".sp-w")', 15000))) { p.push('nothing was highlighted'); return; }
    const w1 = await br.evaluate('document.querySelector(".sp-w").textContent');
    const t1 = await br.evaluate('+document.querySelector(".listen-bar .seek").value');
    await new Promise((r) => setTimeout(r, 4000));
    const w2 = await br.evaluate('document.querySelector(".sp-w")?.textContent');
    const t2 = await br.evaluate('+document.querySelector(".listen-bar .seek").value');
    if (!(t2 > t1)) p.push(`the voice did not move on (${t1} -> ${t2})`);
    if (w1 === w2) p.push('the highlighted word did not change');
    const s1 = await br.evaluate('document.querySelector(".sp-w").dataset.s');
    await br.click('+15');
    await new Promise((r) => setTimeout(r, 600));
    const s2 = await br.evaluate('document.querySelector(".sp-w")?.dataset.s');
    if (s1 === s2) p.push('skipping 15 seconds did not move the highlight');
    if (await br.evaluate('document.querySelectorAll(".listen-bar .chip").length > 1')) {
      await br.click('Emma');
      await new Promise((r) => setTimeout(r, 2500));
      if (!(await br.evaluate('document.querySelector(".listen-bar .play").getAttribute("aria-label") === "Pause"'))) p.push('switching to Emma stopped the voice');
      if (!(await br.evaluate('document.querySelectorAll(".sp-w").length > 0'))) p.push('no highlight after switching voice');
    }
    await br.click('✕');
    if (await br.evaluate('document.querySelector(".listen-bar") && !document.querySelector(".listen-bar").hidden')) p.push('the player did not close');
  });
  // A review session: grade a card, see the schedule saved.
  await check('session', '#/review', 'review', null, async (br, p) => {
    await br.click('Start');
    await br.waitFor('document.querySelector(".flash")');
    await br.click('Show answer');
    await br.waitFor('document.querySelector(".grades")');
    await br.click('Good');
    await br.waitFor('document.querySelector(".flash")');
    const saved = await br.evaluate('JSON.parse(localStorage.getItem("aipath.v1")).log');
    if (!Object.values(saved).some((d) => d.reviews === 1)) p.push('the review was not saved');
  });
  // Ticking a plan step is remembered.
  await check('tick', '#/today', 'today', 'steps done', async (br, p) => {
    await br.evaluate('document.querySelector(".task .check").click()');
    const ticked = await br.evaluate('Object.keys(JSON.parse(localStorage.getItem("aipath.v1")).tasks).length');
    if (ticked !== 1) p.push('the tick was not saved');
  });
  // Search finds the section that explains the sigmoid.
  await check('search', '#/notes', 'notes', 'Notes', async (br, p) => {
    await br.evaluate('(() => { const i = document.getElementById("q"); i.value = "sigmoid"; i.dispatchEvent(new Event("input")); })()');
    if (!(await br.waitFor('document.querySelectorAll("a.card").length > 3', 5000))) p.push('search returned nothing for "sigmoid"');
  });
  // Notes search also finds the video page that explains a word.
  await check('search-video', '?o=7#/notes', 'notes', 'Notes', async (br, p) => {
    await br.evaluate('(() => { const i = document.getElementById("q"); i.value = "ROC"; i.dispatchEvent(new Event("input")); })()');
    if (!(await br.waitFor('[...document.querySelectorAll("a.card")].some((a) => /Video · Session 4/.test(a.textContent) && a.getAttribute("href") === "#/notes/v/4jRBRDbJemM")', 5000))) p.push('searching "ROC" in Notes found no video note');
  });
  // The exam checks above passed a course: when that was the first one, Today moves on to the next.
  const passedFirst = [banked?.id, practised?.id].includes(ready[0].id);
  await check('today-courses', '?o=30#/today', 'today', 'Next lesson', continueCard(ready[passedFirst ? 1 : 0]));
  await check('progress-courses', '?o=31#/progress', 'progress', 'Courses', async (br, p) => {
    if (!(await br.evaluate(`document.querySelectorAll(".course-row .steps").length === ${ready.length}`))) p.push('Progress does not show the steps of every course');
  });
  await check('search-course', '?o=32#/notes', 'notes', 'Notes', async (br, p) => {
    await br.evaluate('(() => { const i = document.getElementById("q"); i.value = "probability"; i.dispatchEvent(new Event("input")); })()');
    if (!(await br.waitFor('[...document.querySelectorAll("a.card")].some((a) => /Course · Agentic AI foundations/.test(a.textContent) && /^#\\/courses\\/agentic-ai-foundations\\//.test(a.getAttribute("href")))', 5000))) p.push('searching "probability" in Notes found no course section');
  });
  // Farsi: off by default; the setting turns it on everywhere, and nothing scrolls sideways.
  await check('farsi-off', '?o=8#/notes/e', 'notes', 'Glossary', async (br, p) => {
    if (await br.evaluate('[...document.querySelectorAll(".fa")].some((e) => e.offsetHeight > 0)')) p.push('Farsi is visible while the setting is off');
  });
  await check('farsi-switch', '?o=9#/progress', 'progress', 'Farsi explanations', async (br, p) => {
    await br.evaluate('document.getElementById("farsi").click()');
    if (!(await br.waitFor('document.body.classList.contains("fa-on") && document.getElementById("farsi").getAttribute("aria-checked") === "true"', 3000))) p.push('the Farsi switch did not turn on');
  });
  await check('farsi-glossary', '?o=10#/notes/e', 'notes', 'Glossary', async (br, p) => {
    if (!(await br.evaluate('[...document.querySelectorAll(".fa")].filter((e) => e.offsetHeight > 0 && getComputedStyle(e).direction === "rtl").length > 50'))) p.push('the glossary shows no Farsi');
  });
  await check('farsi-card', '?o=11#/watch/4jRBRDbJemM', 'watch', null, async (br, p) => {
    if (!(await br.click('Quick check'))) { p.push('no Quick check button'); return; }
    if (!(await br.waitFor('document.querySelector(".flash")', 5000))) { p.push('the quick check did not start'); return; }
    await br.click('Show answer');
    if (!(await br.evaluate('document.querySelectorAll(".flash .fa").length >= 2'))) p.push('the review card shows no Farsi (question and answer)');
  });
  await check('farsi-chapter', '?o=13#/notes/ch-14', 'notes', 'Neural networks', async (br, p) => {
    if (!(await br.evaluate('[...document.querySelectorAll("article.read .fa")].filter((e) => e.offsetHeight > 0 && getComputedStyle(e).direction === "rtl").length > 30'))) p.push('chapter 14 shows too little Farsi');
    if (!(await br.evaluate('!!document.querySelector("article.read li > .fa")'))) p.push('no Farsi inside list items');
  });
  await check('farsi-chapter-1', '?o=14#/notes/ch-1', 'notes', 'What machine learning is', async (br, p) => {
    if (!(await br.evaluate('[...document.querySelectorAll("article.read .fa")].filter((e) => e.offsetHeight > 0).length > 30'))) p.push('chapter 1 shows too little Farsi');
  });
  await check('farsi-video-note', '?o=15#/notes/v/4jRBRDbJemM', 'notes', 'Watch the video', async (br, p) => {
    if (!(await br.evaluate('[...document.querySelectorAll("article.vtext .fa")].filter((e) => e.offsetHeight > 0 && getComputedStyle(e).direction === "rtl").length >= 5'))) p.push('the video note shows no Farsi');
  });
  await check('farsi-off-again', '?o=12#/progress', 'progress', 'Farsi explanations', async (br, p) => {
    await br.evaluate('document.getElementById("farsi").click()');
    if (!(await br.waitFor('!document.body.classList.contains("fa-on")', 3000))) p.push('the Farsi switch did not turn off');
  });
  // Offline: after one visit the service worker has saved everything, and the app opens with no network.
  await check('online', '#/today', 'today', 'Your track');
  const cached = await b.evaluate('navigator.serviceWorker.ready.then(() => caches.keys()).then(async (keys) => { const c = await caches.open(keys[0]); return (await c.keys()).length; })').catch(() => 0);
  console.log(`   service worker cache: ${cached} files`);
  if (cached < 40) { failed++; console.log('✗ the service worker did not cache the app'); }
  if (!(await b.evaluate('caches.match("content/courses/agentic-ai-foundations/exam.json").then((r) => !!r)').catch(() => false))) { failed++; console.log('✗ the exam file is not saved for offline use'); }
  await b.offline(true);
  // "?o=n" makes each of these a real page load (a changed hash alone would not reload the page).
  await check('offline-today', '?o=1#/today', 'today', 'Your track');
  await check('offline-chapter', '?o=2#/notes/ch-9', 'notes', 'Logistic regression', async (br, p) => { if (!(await br.evaluate('[...document.images].every((i) => i.complete && i.naturalWidth > 0)'))) p.push('an image is missing offline'); });
  await check('offline-ideas', '?o=39#/notes/i/context', 'notes', 'RAG');
  await check('offline-review', '?o=3#/review', 'review', 'Review');
  await check('offline-course', '?o=4#/courses/agentic-ai-foundations/what-an-llm-is', 'courses', 'What an LLM is', async (br, p) => {
    if (!(await br.evaluate('document.querySelector("article.read")?.textContent.length > 200'))) p.push('the section text is not available offline');
  });
  await b.offline(false);
} finally {
  await b.close();
  server.close();
}
console.log(failed ? `\n${failed} screen(s) failed` : '\nAll screens OK');
process.exit(failed ? 1 : 0);
