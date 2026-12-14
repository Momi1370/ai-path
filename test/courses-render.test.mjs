import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanMarkdown, sectionHash, scrub } from '../tools/courses/clean.mjs';
import { renderCourseMarkdown } from '../tools/courses/render.mjs';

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
