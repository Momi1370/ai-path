import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateCatalog } from '../tools/courses/catalog.mjs';

const course = (id, extra = {}) => ({ id, title: id, level: 'mid', summary: 's', state: 'ready', prerequisites: [], repo: `datamindedacademy/${id}`, license: 'MIT', extractor: 'outline-cards', ...extra });
const ok = { courses: [course('a'), course('b', { prerequisites: ['a'] })] };

test('a valid catalog has no problems', () => {
  assert.deepEqual(validateCatalog(ok), []);
});

test('a duplicate id is a problem', () => {
  assert.match(validateCatalog({ courses: [course('a'), course('a')] }).join('\n'), /duplicate id a/);
});

test('an unknown prerequisite is a problem', () => {
  assert.match(validateCatalog({ courses: [course('a', { prerequisites: ['zzz'] })] }).join('\n'), /unknown prerequisite zzz/);
});

test('a prerequisite listed after its course is a problem', () => {
  assert.match(validateCatalog({ courses: [course('a', { prerequisites: ['b'] }), course('b')] }).join('\n'), /comes after/);
});

test('a ready course needs an extractor', () => {
  assert.match(validateCatalog({ courses: [course('a', { extractor: undefined })] }).join('\n'), /no extractor/);
});

test('a coming course needs no extractor', () => {
  assert.deepEqual(validateCatalog({ courses: [course('a', { state: 'coming', extractor: undefined })] }), []);
});

test('the repo must be a datamindedacademy repository', () => {
  assert.match(validateCatalog({ courses: [course('a', { repo: 'someone/else' })] }).join('\n'), /repo/);
});
