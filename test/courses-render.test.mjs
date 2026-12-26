import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanMarkdown, sectionHash, scrub } from '../tools/courses/clean.mjs';
import { renderCourseMarkdown, renderCourseInline } from '../tools/courses/render.mjs';

test('cleanMarkdown drops comments, scripts, styles and Vue components', () => {
  const out = cleanMarkdown('Hello <!-- secret --> world\n\n<script>alert(1)</script>\n<style>p{}</style>\n\n<RagPasteAll />\n\nEnd');
  assert.doesNotMatch(out, /secret|alert|p\{\}|RagPasteAll/);
  assert.match(out, /Hello\s+world/);
  assert.match(out, /End/);
});

test('cleanMarkdown drops click markers and v-click attributes', () => {
  const out = cleanMarkdown('[click] Next point\n\n<div v-click="2" class="x">Body</div>');
  assert.doesNotMatch(out, /\[click\]|v-click/);
  assert.match(out, /Next point/);
});

test('cleanMarkdown drops lines marked TODO or [verify]', () => {
  const out = cleanMarkdown('Keep this\nTODO fix later\nA claim [verify] here\nAnd this');
  assert.equal(out, 'Keep this\nAnd this');
});

test('cleanMarkdown collapses runs of blank lines', () => {
  assert.equal(cleanMarkdown('a\n\n\n\n\nb'), 'a\n\nb');
});

test('sectionHash ignores whitespace changes but sees a changed word', () => {
  assert.equal(sectionHash('one  two\n\nthree'), sectionHash('one two three'));
  assert.notEqual(sectionHash('one two three'), sectionHash('one two four'));
});

test('rendering never produces a live script tag', () => {
  assert.doesNotMatch(renderCourseMarkdown('<script>alert(1)</script> hi'), /<script/i);
});

test('rendering never produces a live img with an event handler', () => {
  assert.doesNotMatch(renderCourseMarkdown('<img src=x onerror=alert(1)>'), /<img/i);
});

test('rendering drops javascript: links', () => {
  assert.doesNotMatch(renderCourseMarkdown('[x](javascript:alert(1))'), /href="javascript:/i);
});

test('rendering keeps https links and opens them safely', () => {
  assert.match(renderCourseMarkdown('[ok](https://example.com)'), /<a href="https:\/\/example\.com" target="_blank" rel="noopener">ok<\/a>/);
});

test('a relative link is resolved against baseUrl', () => {
  assert.match(renderCourseMarkdown('[f](docs/a.md)', { baseUrl: 'https://github.com/o/r/blob/abc/' }), /href="https:\/\/github\.com\/o\/r\/blob\/abc\/docs\/a\.md"/);
});

test('images from upstream are not rendered', () => {
  assert.doesNotMatch(renderCourseMarkdown('![x](/img/a.png)'), /<img/i);
});

test('scrub applies each [pattern, replacement] pair and leaves text without a match alone', () => {
  assert.equal(scrub("Stefan's picture (review 20 Nov) of Stefan", [["Stefan's", "the author's"], ['\\s*\\(review \\d+ \\w+\\)', ''], ['Stefan', 'the author']]), "the author's picture of the author");
  assert.equal(scrub('nothing here', [['zzz', 'y']]), 'nothing here');
  assert.equal(scrub('keep', undefined), 'keep');
});

test('scrub patterns match at the start of every line', () => {
  assert.equal(scrub('first\n~2 min. second\nBridge: skip me\nthird', [['^~[\\d.]+ min\\.? ?', ''], ['^Bridge:.*\\n?', '']]), 'first\nsecond\nthird');
});

test('cleanMarkdown can keep TODO lines (exercise text says "fill in TODO 1")', () => {
  assert.equal(cleanMarkdown('Fill in TODO 1 to 3', { dropTodo: false }), 'Fill in TODO 1 to 3');
  assert.equal(cleanMarkdown('Fill in TODO 1 to 3'), '');
});

test('text after an opening code, pre or script tag is still escaped', () => {
  for (const md of ['<code> a <img src=x onerror=alert(1)//', 'hi <script> x <img src=x onerror=alert(1)', 'text <kbd>y <b onmouseover=alert(1) ', 'a <pre> <svg onload=alert(1)//']) {
    assert.doesNotMatch(renderCourseMarkdown(md), /<(img|b |svg)/i, md);
    assert.doesNotMatch(renderCourseInline(md), /<(img|b |svg)/i, md);
  }
});

test('inline rendering keeps code and links and adds no paragraph', () => {
  assert.equal(renderCourseInline('Use `a < b`'), 'Use <code>a &lt; b</code>');
  assert.equal(renderCourseInline('> 80% of 1. runs'), '&gt; 80% of 1. runs');
  assert.doesNotMatch(renderCourseInline('<img src=x onerror=alert(1)> [x](javascript:alert(1))'), /<img|href/i);
});

test('cleanMarkdown leaves placeholders in code blocks that are indented inside a list', () => {
  const md = [
    '1. Run it:', '', '   ```bash', '   uv run eval --label <what-you-changed> \\', '     --kind <kind>', '   ```', '',
    '2. Then:', '', '      ````text', '      ```', '      <your baseline run>', '      ```', '      ````', '',
    '- Also:', '', '  ~~~', '  <your-fix>', '  ~~~', '', 'After <Component>x</Component> <b>bold</b>.',
  ].join('\n');
  const out = cleanMarkdown(md);
  for (const kept of ['<what-you-changed>', '<kind>', '<your baseline run>', '<your-fix>']) assert.ok(out.includes(kept), `${kept} was stripped`);
  assert.match(out, /After {2}bold\./);
  assert.match(renderCourseMarkdown(out), /--label &lt;what-you-changed&gt;/);
});

test('a closing fence must match the opening one, so HTML after a code block is still stripped', () => {
  const out = cleanMarkdown('  ```\n  <keep>\n  ```python\n  <keep2>\n  ```\n<b>gone</b>\n\n~~~\n```\n<keep3>\n~~~\n<i>also gone</i>');
  assert.match(out, /<keep>[\s\S]*<keep2>[\s\S]*<keep3>/);
  assert.doesNotMatch(out, /<b>|<i>/);
});

test('a fence that is never closed protects nothing, and backticks inside a line do not open one', () => {
  assert.equal(cleanMarkdown('```\n<b>x</b>'), '```\nx');
  assert.equal(cleanMarkdown('``` not `a` fence <b>x</b>\n<i>y</i>'), '``` not `a` fence x\ny');
});

test('cleanMarkdown keeps a web address in angle brackets: it is a link, not a tag', () => {
  assert.equal(cleanMarkdown('Open <http://127.0.0.1:8082> or <https://example.com/x>.'), 'Open <http://127.0.0.1:8082> or <https://example.com/x>.');
});

const LAB = '## Done when\n\nIt works.\n\n<details><summary>Solution</summary>\n\nUse **two** calls:\n\n```html\n<details><summary>in code</summary>\n:::\n</details>\n```\n\n</details>\n\nAfter.';

test('a collapsed block in an exercise stays collapsed, so the solution is not shown under the question', () => {
  const html = renderCourseMarkdown(cleanMarkdown(LAB, { folds: true }));
  assert.match(html, /<details class="answers"><summary>Solution<\/summary>\s*<p>Use <strong>two<\/strong> calls:<\/p>[\s\S]*&lt;details&gt;[\s\S]*<\/details>\s*<p>After\.<\/p>/);
  assert.equal(html.match(/<details/g).length, 1);
  assert.equal(html.match(/<\/details>/g).length, 1);
  assert.doesNotMatch(cleanMarkdown(LAB), /^:::details/m);   // sections are unchanged: their hashes must not move
});

test('a collapsed block keeps text safe and a block that is never closed is plain text', () => {
  assert.match(renderCourseMarkdown(':::details <img src=x onerror=alert(1)>\n\n<b>hi</b>\n\n:::'), /<summary>&lt;img src=x onerror=alert\(1\)&gt;<\/summary>[\s\S]*&lt;b&gt;/);
  assert.doesNotMatch(renderCourseMarkdown(':::details Open\n\ntext'), /<details/);
  assert.doesNotMatch(renderCourseMarkdown(cleanMarkdown('text\n\n</details>\n\nmore', { folds: true })), /:::/);
});
