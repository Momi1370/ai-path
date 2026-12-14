// The course catalog lives in the plan repo: courses/catalog.json (order, prerequisites, source repo).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export function validateCatalog(catalog) {
  const problems = [];
  const seen = new Map();
  (catalog.courses ?? []).forEach((c, i) => {
    if (seen.has(c.id)) problems.push(`duplicate id ${c.id}`);
    seen.set(c.id, i);
    if (!/^datamindedacademy\/[\w-]+$/.test(c.repo ?? '')) problems.push(`${c.id}: repo must be datamindedacademy/<name>`);
    if (c.state === 'ready' && !c.extractor) problems.push(`${c.id}: ready course has no extractor`);
  });
  for (const c of catalog.courses ?? []) {
    for (const p of c.prerequisites ?? []) {
      if (!seen.has(p)) problems.push(`${c.id}: unknown prerequisite ${p}`);
      else if (seen.get(p) > seen.get(c.id)) problems.push(`${c.id}: prerequisite ${p} comes after it`);
    }
  }
  return problems;
}

export async function loadCatalog(planDir) {
  const catalog = JSON.parse(await readFile(join(planDir, 'courses/catalog.json'), 'utf8'));
  const problems = validateCatalog(catalog);
  if (problems.length) throw new Error(`courses/catalog.json: ${problems.join('; ')}`);
  return catalog;
}
