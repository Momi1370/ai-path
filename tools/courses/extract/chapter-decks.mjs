// Context-engineering extractor. Each chapter is one deck file (options.chapters[].part). A `layout: section`
// slide after the first one starts a new section; the chapter's own divider and its owner note are not imported.
import { cleanMarkdown, sectionHash, scrub } from '../clean.mjs';
import { slugify } from './outline-cards.mjs';
import { walkDeck, slideNotes } from './deck.mjs';

// A slide body mixes markdown with Vue and HTML for the diagrams. Keep the plain markdown blocks (and code
// fences); drop any block that carries markup, template syntax or click bindings.
export function plainBlocks(body) {
  const blocks = body.split(/^(```[\s\S]*?^```)/m).flatMap((part, i) => (i % 2 ? [part] : part.split(/\n\s*\n/)));
  return blocks.filter((b) => b.trim() && (/^```/.test(b.trim()) || !/[<>]|\{\{|\}\}|\$clicks|v-[a-z]+|=>/.test(b))).join('\n\n');
}

const h1 = (body) => /^# (.+)$/m.exec(body)?.[1].trim();

export async function piece(repoDir, slide) {
  const { text: notes, files } = await slideNotes(repoDir, slide);
  const title = h1(slide.body) ?? slide.fm.label ?? slide.fm.title ?? '';
  const body = cleanMarkdown(plainBlocks(slide.body.replace(/<!--[\s\S]*?-->/g, '').replace(/^# .+$/m, '')));
  const text = [body, cleanMarkdown(notes)].filter(Boolean).join('\n\n');
  return text ? { markdown: `### ${title}\n\n${text}`, files: [slide.file, ...files] } : null;
}

export async function extractChapterDecks(repoDir, course) {
  const sections = [];
  for (const chapter of course.options?.chapters ?? []) {
    const slides = await walkDeck(repoDir, chapter.part);
    const rest = slides[0]?.fm.layout === 'section' ? slides.slice(1) : slides;
    let current = { title: `${chapter.title} · ${chapter.intro ?? 'Overview'}`, pieces: [] };
    const close = () => { if (current.pieces.length) sections.push(current); };
    for (const slide of rest) {
      if (slide.fm.layout === 'section') {
        close();
        const t = slide.fm.title || h1(slide.body) || 'Part';
        current = { title: t.startsWith(chapter.title) ? t : `${chapter.title} · ${t}`, pieces: [] };
        continue;
      }
      const p = await piece(repoDir, slide);
      if (p) current.pieces.push(p);
    }
    close();
  }
  const used = new Set();
  return sections.map((s, order) => {
    let id = slugify(s.title);
    while (used.has(id)) id += '-2';
    used.add(id);
    const markdown = cleanMarkdown(scrub(s.pieces.map((p) => p.markdown).join('\n\n'), course.options?.replace));
    return { id, title: s.title, order, files: [...new Set(s.pieces.flatMap((p) => p.files))], markdown, hash: sectionHash(markdown) };
  });
}
