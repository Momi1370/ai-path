// Foundations extractor. The deck's source of truth is slides/outline.md: one `## N. Title` card per slide
// with fields (Section, Title, Narrative, Visual, ...). Only what is taught is kept: the Title and the Narrative.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cleanMarkdown, sectionHash, scrub } from '../clean.mjs';

const OUTLINE = 'slides/outline.md';
const SKIPPED_TYPES = new Set(['cover', 'agenda', 'section divider', 'end', 'statement']);

export const slugify = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-');

// [{ heading, fields: { Name: { inline: string, bullets: string[] } } }]
export function parseCards(text) {
  const cards = [];
  for (const block of text.split(/^## (?=\d+\. )/m).slice(1)) {
    const [heading, ...lines] = block.split('\n');
    const fields = {};
    let current = null;
    for (const line of lines) {
      const f = /^- \*\*([^*]+)\*\*:\s*(.*)$/.exec(line);
      if (f) { current = fields[f[1]] = { inline: f[2].trim(), bullets: [] }; continue; }
      const b = /^\s+- (.*)$/.exec(line);
      if (b && current) current.bullets.push(b[1].trim());
      else if (/^---\s*$/.test(line)) current = null;
    }
    cards.push({ heading: heading.replace(/^\d+\.\s*/, '').trim(), fields });
  }
  return cards;
}

// Sections are curated in the catalog: options.sections = [{ title, from }], where `from` is the heading of the
// first card of the section; a section runs until the next one starts. The outline's own Section labels
// interleave (History, The LLM, Timeline...), so they are only used for exclusion.
export function sectionsFromOutline(text, course) {
  const excludedSections = new Set(course.exclude?.sections ?? []);
  const excludedCards = new Set(course.exclude?.cards ?? []);
  const defs = course.options?.sections ?? [];
  const cards = parseCards(text).filter((card) => {
    const f = card.fields;
    const type = (f.Type?.inline ?? '').toLowerCase();
    return !f.Hidden && !SKIPPED_TYPES.has(type) && f.Narrative?.bullets.length && !excludedSections.has(f.Section?.inline ?? '') && !excludedCards.has(card.heading);
  });
  const starts = defs.map((d) => {
    const at = cards.findIndex((c) => c.heading === d.from);
    if (at < 0) throw new Error(`${course.id}: section "${d.title}" starts at "${d.from}", which is not in the outline any more`);
    return at;
  });
  const used = new Set();
  return defs.map((d, order) => {
    const end = Math.min(...starts.filter((x) => x > starts[order]), cards.length);
    const pieces = cards.slice(starts[order], end).map((card) => {
      const body = card.fields.Narrative.bullets.join('\n\n').replace(/`\[added\]`\s*/g, '');
      return `### ${(card.fields.Title?.inline || card.heading).trim()}\n\n${body}`;
    });
    let id = slugify(d.title);
    while (used.has(id)) id += '-2';
    used.add(id);
    const markdown = cleanMarkdown(scrub(pieces.join('\n\n'), course.options?.replace));
    return { id, title: d.title, order, files: [OUTLINE], markdown, hash: sectionHash(markdown) };
  });
}

export async function extractOutlineCards(repoDir, course) {
  return sectionsFromOutline(await readFile(join(repoDir, OUTLINE), 'utf8'), course);
}
