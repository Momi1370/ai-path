// Renders imported course text to HTML. The text comes from outside, so raw HTML is escaped,
// images are dropped and only http(s), in-page and resolvable relative links survive.
import { Marked } from 'marked';

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function renderCourseMarkdown(md, { baseUrl } = {}) {
  const marked = new Marked({ gfm: true, breaks: false });
  marked.use({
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
  return marked.parse(md);
}
