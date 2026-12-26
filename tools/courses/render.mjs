// Renders imported course text to HTML. The text comes from outside, so raw HTML is escaped,
// images are dropped and only http(s), in-page and resolvable relative links survive.
import { Marked } from 'marked';
import { fenceEnd } from './clean.mjs';

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function courseMarked(baseUrl) {
  const marked = new Marked({ gfm: true, breaks: false });
  marked.use({
    // marked stops escaping text after an opening <code>, <pre>, <kbd> or <script> tag, which lets markup through
    tokenizer: { inlineText() { this.lexer.state.inRawBlock = false; return false; } },
    renderer: {
      html: (html) => escapeHtml(html),
      image: (href, title, text) => escapeHtml(text ?? ''),
      link(href, title, text) {
        if (href?.startsWith('#')) return `<a href="${escapeHtml(href)}">${text}</a>`;
        try {
          const url = new URL(href, baseUrl);
          if (!/^https?:$/.test(url.protocol)) return text;
          return `<a href="${escapeHtml(/^https?:/i.test(href) ? href : url.href)}" target="_blank" rel="noopener">${text}</a>`;
        } catch { return text; }
      },
      table: (header, body) => `<div class="tbl"><table><thead>${header}</thead><tbody>${body}</tbody></table></div>\n`,
    },
  });
  return marked;
}

// [{ title, md }]: ":::details Title" ... ":::" blocks have a title, the text between them has none.
function folds(md) {
  const lines = md.split('\n'), out = [];
  let text = [], open = null;
  const flush = (title) => { out.push({ title, md: text.join('\n') }); text = []; };
  for (let i = 0; i < lines.length; i++) {
    const end = fenceEnd(lines, i);
    if (end >= 0) { text.push(...lines.slice(i, end + 1)); i = end; continue; }
    const start = /^:::details (.*)$/.exec(lines[i]);
    if (start && open === null) { flush(null); open = start[1]; }
    else if (/^:::\s*$/.test(lines[i])) { if (open !== null) { flush(open); open = null; } }
    else text.push(lines[i]);
  }
  if (open !== null) text.unshift(open);   // never closed: plain text
  flush(null);
  return out;
}

export function renderCourseMarkdown(md, { baseUrl } = {}) {
  const marked = courseMarked(baseUrl);
  return folds(md).map((p) => (p.title === null ? marked.parse(p.md) : `<details class="answers"><summary>${escapeHtml(p.title)}</summary>\n${marked.parse(p.md)}</details>\n`)).join('');
}
// For one line that sits inside other markup (a question, an option, a card): no paragraph, list or heading.
export const renderCourseInline = (md, { baseUrl } = {}) => courseMarked(baseUrl).parseInline(md);
