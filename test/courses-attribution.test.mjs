import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), 'utf8');

test('every ready course credits its source repository, its licence, its version and its date', async () => {
  const catalog = JSON.parse(await read('content/courses/catalog.json'));
  const notices = await read('THIRD_PARTY_NOTICES.md');
  const ready = catalog.courses.filter((c) => c.state === 'ready');
  assert.ok(ready.length >= 2);
  for (const c of ready) {
    assert.match(notices, new RegExp(`https://github.com/${c.repo}`), `${c.id} is missing from THIRD_PARTY_NOTICES.md`);
    assert.equal(c.license, 'MIT');
    assert.match(c.commit, /^[0-9a-f]{40}$/);
    assert.match(c.date, /^\d{4}-\d\d-\d\d/);
  }
  assert.match(notices, /Dataminded Academy/);
  assert.match(notices, /Copyright \(c\) 2026 Dataminded/);
});
