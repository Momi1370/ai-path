// Reads a Slidev deck: slides are separated by `---`, may start with a front matter block, and
// `src:` front matter pulls in another file. The deck comes from outside, so every path is kept inside the repo.
import { readFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';

const inside = (root, file) => file === root || file.startsWith(root + sep);
const looksYaml = (seg) => {
  const lines = seg.split('\n').filter((l) => l.trim());
  return lines.length > 0 && lines.every((l) => /^[\w-]+:(\s|$)|^\s+\S|^\s*-\s/.test(l)) && lines.some((l) => /^[\w-]+:(\s|$)/.test(l));
};
const parseYaml = (seg) => Object.fromEntries(seg.split('\n').map((l) => /^([\w-]+):\s*(.*)$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2].trim().replace(/^(["'])(.*)\1$/, '$2')]));

// [{ fm: {key: value}, body: string }]
export function splitSlides(text) {
  const segs = [[]];
  let fence = false, comment = false;
  for (const line of text.split('\n')) {
    if (!comment && /^```/.test(line)) fence = !fence;
    if (!fence) {
      if (!comment && line.includes('<!--') && !line.includes('-->')) comment = true;
      else if (comment && line.includes('-->')) comment = false;
    }
    if (!fence && !comment && /^---\s*$/.test(line)) segs.push([]);
    else segs.at(-1).push(line);
  }
  const parts = segs.map((s) => s.join('\n'));
  const slides = [];
  for (let i = 0; i < parts.length; i++) {
    const s = parts[i];
    if (!s.trim()) continue;
    if (looksYaml(s) && i + 1 < parts.length) { slides.push({ fm: parseYaml(s), body: parts[i + 1] }); i++; } else slides.push({ fm: {}, body: s });
  }
  return slides;
}

// Every slide of a deck file in order, following `src:` imports. [{ fm, body, file }] with repo-relative paths.
export async function walkDeck(repoDir, file, depth = 0) {
  const root = resolve(repoDir);
  const abs = resolve(root, file);
  if (!inside(root, abs) || depth > 6) throw new Error(`deck path ${file} is outside the repository or nested too deep`);
  const slides = splitSlides(await readFile(abs, 'utf8'));
  const out = [];
  for (const slide of slides) {
    if (!slide.fm.src) { out.push({ ...slide, file }); continue; }
    const [target, anchor] = slide.fm.src.split('#');
    const childAbs = resolve(dirname(abs), target);
    if (!inside(root, childAbs)) throw new Error(`deck path ${slide.fm.src} is outside the repository`);
    const child = await walkDeck(root, childAbs.slice(root.length + 1), depth + 1);
    out.push(...(anchor ? child.slice(Number(anchor) - 1, Number(anchor)) : child));
  }
  return out;
}

// Speaker notes of a slide: the `notes:` file (path relative to the deck's slides folder) and any comments in the body.
export async function slideNotes(repoDir, slide) {
  const root = resolve(repoDir);
  const texts = [], files = [];
  if (slide.fm.notes) {
    const rel = `slides/${slide.fm.notes}`;
    const abs = resolve(root, rel);
    if (inside(root, abs)) {
      try { texts.push(await readFile(abs, 'utf8')); files.push(rel); } catch { /* no notes file: the slide stands on its own */ }
    }
  }
  for (const m of slide.body.matchAll(/<!--([\s\S]*?)-->/g)) texts.push(m[1]);
  return { text: texts.map((t) => t.trim()).filter(Boolean).join('\n\n'), files };
}
