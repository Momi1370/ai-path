// Cleans markdown imported from a source repository, and hashes a section's text.
export const fnv = (s) => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

// Hash of the words only: whitespace changes do not count as a change.
export const sectionHash = (md) => fnv(md.replace(/\s+/g, ' ').trim());

const stripTags = (text) => text
  .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
  .replace(/<([A-Z][\w-]*)\b[^>]*\/>/g, '')                  // Vue components: <RagPasteAll />
  .replace(/<([A-Z][\w-]*)\b[^>]*>[\s\S]*?<\/\1>/g, '')      // <Component>...</Component>
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<(?!https?:\/\/)\/?[A-Za-z][^>\n]*>/g, '');        // any other tag (not a <https://...> link): keep its text

// The last line of the code block that opens at line `i`, or -1. A fence may be indented (a block inside a list);
// it closes on a line of the same mark, at least as long, with nothing after it.
export function fenceEnd(lines, i) {
  const mark = /^[ \t]*(`{3,}(?=[^`]*$)|~{3,})/.exec(lines[i])?.[1];
  if (!mark) return -1;
  const close = new RegExp(`^[ \\t]*${mark[0]}{${mark.length},}[ \\t\\r]*$`);
  return lines.findIndex((line, k) => k > i && close.test(line));
}

// Fenced code and inline code are left exactly as they are.
function outsideCode(md, fn) {
  const lines = md.split('\n'), out = [];
  let prose = [];
  const flush = () => {
    if (prose.length) out.push(prose.join('\n').split(/(`[^`\n]*`)/).map((p, i) => (i % 2 ? p : fn(p))).join(''));
    prose = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const end = fenceEnd(lines, i);
    if (end < 0) { prose.push(lines[i]); continue; }
    flush();
    out.push(lines.slice(i, end + 1).join('\n'));
    i = end;
  }
  flush();
  return out.join('\n');
}

// A collapsed block (a solution, a hint) becomes ":::details Title" ... ":::", which render.mjs folds again.
const markFolds = (text) => text
  .replace(/<details\b[^>\n]*>\s*<summary\b[^>\n]*>(.*?)<\/summary>/gi, (m, title) => `\n\n:::details ${stripTags(title).trim()}\n\n`)
  .replace(/<\/details>/gi, '\n\n:::\n\n');

export function cleanMarkdown(md, { dropTodo = true, folds = false } = {}) {
  let text = md.replace(/<!--[\s\S]*?-->/g, '');
  if (folds) text = outsideCode(text, markFolds);
  text = outsideCode(text, stripTags);
  text = text.replace(/\[click\]\s*/g, '').replace(/\sv-click(="[^"]*")?/g, '');
  if (dropTodo) text = text.split('\n').filter((l) => !/\bTODO\b|\[verify\]/.test(l)).join('\n');
  return text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Catalog-driven replacements of text that does not belong in the app (a trainer's first name,
// "(review 20 Nov)" notes). `pairs` is [[regexSource, replacement], ...].
export const scrub = (md, pairs = []) => pairs.reduce((text, [pattern, to]) => text.replace(new RegExp(pattern, 'gm'), to), md);
