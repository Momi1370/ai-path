# AI Path

Learn AI engineering on your phone: a track of six courses with lessons, labs, exams and practicals, plus a machine learning textbook, videos and spaced-repetition review cards. One installable web app that also works offline.

**Open the app:** https://momi1370.github.io/ai-path/

## Install on iPhone

1. Open the link above in **Safari**.
2. Tap **Share → Add to Home Screen**.
3. Open it once while online. After that, the notes, cards and plan work without internet. Videos need internet.

Your progress stays on your phone. Use **Progress → Settings and backup** to save a backup file before you clear Safari data or change phones.

## What is inside

- **Today**: your current course with its next step (lesson, lab, exam, then practical), the six-course track, the cards due, and the machine learning sessions of the plan with tick boxes (folded when that week is over).
- **Watch**: three lists. **Courses** has a few YouTube videos per course, made by other people, each linked to its lesson. **Machine learning** is a book of **sessions** (session N = plan week N), each with its videos in order, so you can find and rewatch any video from any week. Every video has its own page: the player, a **text version** (what it teaches, key points, one line to remember), a quick check from its chapter, and previous/next. The search box finds a video by what it explains (for example "ROC"). The **Index** tab keeps the flat list.
- **Review**: about 535 cards (questions, glossary terms, formulas) from the courses and the notes. New cards come first from what you have read, then from your current course. They are scheduled with [FSRS](https://github.com/open-spaced-repetition/ts-fsrs), like Taalmaatje. New cards per day can be 3, 5, 10 or 15.
- **Notes**: first the **key ideas** of the six courses (MCP, harness, RAG and so on: what it is, how it works, an example), then the machine learning textbook: 18 chapters, a formula sheet, a reading list, a glossary and full-text search. Your place in each chapter is remembered. **Listen** reads a chapter aloud in a recorded voice (Heart or Emma), highlights the sentence and the word being read, scrolls along, and continues with the next chapter. Tap a sentence to hear it from there. Speed 0.85× to 1.75×, lock-screen controls included.
- **Courses**: the Dataminded Academy repositories as courses, in a fixed order from mid level to advanced. Each course is split into sections with a lesson note, review cards and a 3-question check, plus the repository's own text (the **Source** view, with a link to the exact file). A course has laptop-only exercises to tick off and a 15-question exam (pass mark 80 %). A section is flagged when its source changed after you read it or after its note was written. A course in the job-ready format adds a worked example per section, a lab guide per exercise, an exam drawn from a separate question bank (spread over the sections, option order shuffled, a reason and a section to reread for each wrong answer) and a self-assessed practical exam with a points rubric. A source repository without a licence is never copied: the course shows original writing and links to the files.
- **Proof of work** (from Courses or Progress): per course a public project link, the measured result and a CV line. Complete entries (exam and practical passed) can be downloaded as one self-contained HTML page to host anywhere.
- **Progress**: lessons read, exams passed, the four steps of every course, videos watched, chapters read, streak, cards by memory stage, reviews per day, and the settings, including **Farsi explanations**.
- **Farsi** (Progress, Settings): when it is on, a right-to-left Farsi explanation appears under each English paragraph, list item and heading of the chapters, under glossary terms and review cards, and on the video pages, wherever a translation exists. Code, formulas and numbers stay in English. Search also looks in the Farsi text while the setting is on. A chapter that is only partly translated says so at its top.

## Development

```bash
npm install          # build tools only: marked and KaTeX
npm run build        # notes + plan -> content/, assets/ and the voice scripts in tools/tts/scripts/
npm test             # unit tests (Node 22+)
npm run validate     # check the generated content
npm run serve        # http://127.0.0.1:8080
npm run smoke        # headless Chrome opens every screen, then goes offline
npm run workbook -- <course-id>   # printable A4 PDF of a ready course in workbooks/ (git-ignored)
```

The app has no runtime dependencies and no build step: plain ES modules, a hash router, `localStorage` for progress, and a service worker.

## Updating the content

The content comes from a separate private repo (`AI-Engineering-Plan-2026-27`, expected next to this one):

```bash
npm run build        # reads ../AI-Engineering-Plan-2026-27/notes/course-notes.md and plan/this-week.md
python tools/tts/generate.py && node tools/tts/manifest.mjs   # new audio only for chapters whose text changed (see tools/tts/README.md)
npm test && npm run smoke
git add -A && git commit -m "Content: week N" && git push
```

Two more things are kept in this repo, because the private plan repo does not hold them:

- `../AI-Engineering-Plan-2026-27/courses/ideas.md` and `courses/videos.json`: the key ideas and the course videos. The build and `npm run validate` report an idea without an example, a video without a reason, and links to lessons that do not exist.
- `video-notes/<youtube id>.md`: the text page of one video (a small header, then the text). A video joins a session when the plan of that week links it; `video-notes/sessions.json` holds each session's topic, optional outside links (for example a Coursera course) and videos to show first. `npm run validate` fails if a video in a session has no page. Each page says whether it was written from the video's transcript or from the course notes.
- `i18n/fa/<scope>.json`: Farsi translations, one entry per English block, keyed by a hash of that block's English words. When the English changes, the old translation stops matching and is listed as missing (it is never shown as if it were current). `node tools/i18n.mjs status` shows coverage, `todo <scope>` lists what is missing, and `add <scope>` merges new translations from stdin. Scopes: `ch-1` to `ch-18`, `cards`, `videos`.

`tools/build-content.mjs` publishes only the **ML sessions** of the weekly plan, strips clock times, issue links and private remarks, and fails the build if a forbidden word (see `FORBIDDEN` in the script) ends up in any published file. The build track, the calendar and everything personal stay in the private repo.

## Courses

Course data lives in the private plan repo, in `courses/`: `catalog.json` (order, prerequisites, source repository, which sections and exercises to import), `sources.lock.json` (commit, date and a hash of every section), `<course>/source/` and `<course>/tasks/` (imported text, committed so a diff shows what changed upstream; empty for a source without a licence, `"license": null`) and the files we write:

| File in `<course>/` | What it is | Format |
|---|---|---|
| `study/<section>.md` | lesson, optional example, cards, quiz | `tools/courses/study.mjs` |
| `exam/bank.md` | exam questions the lessons never show | `tools/courses/exam.mjs` |
| `exam/practical.md` | brief, hand-in list, rubric, CV line | `tools/courses/exam.mjs` |
| `guide/<task>.md` | lab guide for one exercise | `tools/courses/guide.mjs` |

The exam, practical and guides are optional for a course. `npm run validate` checks what is there: at least 30 bank questions and 2 per section, 4 options, a valid answer and a `Why`, no option or `Why` that points at other options by letter or position (they are shuffled), a rubric of 100 points, and a guide for every exercise. To open a course in the app, set `"state": "ready"` in the catalog, then build and validate.

```bash
npm run sync:courses            # fetch the source repositories, rewrite courses/ in the plan repo, list what changed
npm run build                   # also builds content/courses/ and merges the course cards into content/cards.json
npm run validate                # every section needs a current study note; see the rules above
```

The source material belongs to Dataminded Academy. Where a repository has the MIT licence its text is shown under that licence; where it has none, nothing is copied (see `THIRD_PARTY_NOTICES.md`). Imported text and our own course files are treated as untrusted when rendered: raw HTML is escaped, images and non-http links are dropped.

## Read-aloud audio

The voices are [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0), Heart and Emma, made ahead of time on the Mac: one MP3 per chapter and voice (about 30 MB per voice in total) plus a small JSON file with the time of every sentence and word. Chapter text carries `data-s` / `data-w` marks, so the app highlights what is being read without any speech engine on the phone. Audio is fetched the first time you play a chapter and then kept for offline use. Code, tables, formulas and the answers are not read aloud. Details: `tools/tts/README.md`.

## Licence

The code is MIT (see `LICENSE`). The notes, cards and plan text are not licensed for reuse, except the imported course text in the Courses tab, which is Dataminded Academy's, under the licence of the source repository (see `THIRD_PARTY_NOTICES.md`). Scheduling by [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT); see `THIRD_PARTY_NOTICES.md`.
