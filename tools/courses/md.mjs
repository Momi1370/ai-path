// Small helpers for the course files we write ourselves: front matter and the `## ` parts of a file.
export const unix = (text) => text.replace(/\r\n?/g, '\n');
const unquote = (v) => v.replace(/^(["'])(.*)\1$/, '$2');

export function frontMatter(text) {
  const clean = unix(text);
  const fm = /^---\n([\s\S]*?)\n---\n?/.exec(clean);
  const meta = Object.fromEntries((fm?.[1] ?? '').split('\n').map((l) => /^([\w-]+):\s*(.*)$/.exec(l)).filter(Boolean).map((m) => [m[1], unquote(m[2].trim())]));
  return { meta, body: fm ? clean.slice(fm[0].length) : clean };
}

export const isFence = (line) => /^\s*(```|~~~)/.test(line);

// { 'Lesson': text, ... } split at "## " headings; a "## " line inside a code block is not a heading.
export function parts(body) {
  const out = {};
  let name = null, fence = false;
  for (const line of body.split('\n')) {
    if (isFence(line)) fence = !fence;
    const head = !fence && /^## (.+?)\s*$/.exec(line);
    if (head) { name = head[1]; out[name] = []; } else if (name) out[name].push(line);
  }
  return Object.fromEntries(Object.entries(out).map(([k, lines]) => [k, lines.join('\n').trim()]));
}
