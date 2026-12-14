// Cleans markdown imported from a source repository, and hashes a section's text.
export const fnv = (s) => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

// Hash of the words only: whitespace changes do not count as a change.
export const sectionHash = (md) => fnv(md.replace(/\s+/g, ' ').trim());

const stripTags = (text) => text
  .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
  .replace(/<([A-Z][\w-]*)\b[^>]*\/>/g, '')                  // Vue components: <RagPasteAll />
  .replace(/<([A-Z][\w-]*)\b[^>]*>[\s\S]*?<\/\1>/g, '')      // <Component>...</Component>
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<\/?[A-Za-z][^>\n]*>/g, '');                      // any other tag: keep its text

// Fenced code and inline code are left exactly as they are.
function outsideCode(md, fn) {
  return md.split(/(^```[\s\S]*?^```)/m).map((part, i) => (i % 2 ? part : part.split(/(`[^`\n]*`)/).map((p, j) => (j % 2 ? p : fn(p))).join(''))).join('');
}

export function cleanMarkdown(md, { dropTodo = true } = {}) {
  let text = md.replace(/<!--[\s\S]*?-->/g, '');
  text = outsideCode(text, stripTags);
  text = text.replace(/\[click\]\s*/g, '').replace(/\sv-click(="[^"]*")?/g, '');
  if (dropTodo) text = text.split('\n').filter((l) => !/\bTODO\b|\[verify\]/.test(l)).join('\n');
  return text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Catalog-driven replacements of text that does not belong in the app (a trainer's first name,
// "(review 20 Nov)" notes). `pairs` is [[regexSource, replacement], ...].
export const scrub = (md, pairs = []) => pairs.reduce((text, [pattern, to]) => text.replace(new RegExp(pattern, 'gm'), to), md);
