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
    // a source is either MIT or has no licence at all; without one, no text of it may be published
    assert.ok(c.license === 'MIT' || c.license === null, `${c.id}: unexpected licence ${c.license}`);
    if (c.license === null) {
      const index = JSON.parse(await read(`content/courses/${c.id}/index.json`));
      for (const s of index.sections) assert.equal(JSON.parse(await read(`content/courses/${c.id}/s/${s.id}.json`)).sourceHtml, '', `${c.id}/${s.id}`);
      for (const t of index.tasks) assert.equal(JSON.parse(await read(`content/courses/${c.id}/t/${t.id}.json`)).html, '', `${c.id}/${t.id}`);
    }
    assert.match(c.commit, /^[0-9a-f]{40}$/);
    assert.match(c.date, /^\d{4}-\d\d-\d\d/);
  }
  assert.match(notices, /Dataminded Academy/);
  assert.match(notices, /Copyright \(c\) 2026 Dataminded/);
});
