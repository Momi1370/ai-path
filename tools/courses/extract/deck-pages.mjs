// Decks without section slides: the catalog names the page file each section starts at
// (options.sections = [{ title, from }]); a section runs until the next one starts.
// options.end is the first page after the last section; options.skip lists pages to leave out.
import { cleanMarkdown, sectionHash, scrub } from '../clean.mjs';
import { slugify } from './outline-cards.mjs';
import { walkDeck } from './deck.mjs';
import { piece } from './chapter-decks.mjs';

const page = (slide) => slide.file.split('/').pop().replace(/\.md$/, '');

export async function extractDeckPages(repoDir, course) {
  const { deck = 'slides/slides.md', sections: defs = [], end, skip = [], replace } = course.options ?? {};
  const slides = await walkDeck(repoDir, deck);
  const find = (name) => {
    const at = slides.findIndex((s) => page(s) === name);
    if (at < 0) throw new Error(`${course.id}: page "${name}" is not in the deck any more`);
    return at;
  };
  const starts = [...defs.map((d) => find(d.from)), end ? find(end) : slides.length];
  if (starts.some((s, i) => i && s <= starts[i - 1])) throw new Error(`${course.id}: sections are not in deck order`);
  return Promise.all(defs.map(async (d, order) => {
    const own = slides.slice(starts[order], starts[order + 1]).filter((s) => !skip.includes(page(s)));
    const pieces = (await Promise.all(own.map((s) => piece(repoDir, s)))).filter(Boolean);
    const markdown = cleanMarkdown(scrub(pieces.map((p) => p.markdown).join('\n\n'), replace));
    return { id: slugify(d.title), title: d.title, order, files: [...new Set(pieces.flatMap((p) => p.files))], markdown, hash: sectionHash(markdown) };
  }));
}
