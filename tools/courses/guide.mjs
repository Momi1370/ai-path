// A lab guide (courses/<course>/guide/<task>.md): front matter, then five fixed parts.
import { frontMatter, parts } from './md.mjs';

export const GUIDE_PARTS = ['Goal', 'Before you start', 'Steps', 'Done when', 'Keep as proof'];

export function parseGuide(text) {
  const { meta, body } = frontMatter(text);
  return { task: meta.task ?? '', minutes: Number(meta.minutes) || 0, needs: meta.needs ?? '', body: body.trim(), parts: parts(body) };
}

export function guideProblems(guide, taskId) {
  const p = [];
  if (guide.task !== taskId) p.push(`is for task ${guide.task || '(none)'}, not ${taskId}`);
  if (!(guide.minutes > 0)) p.push('no minutes');
  if (!guide.needs) p.push('no needs');
  for (const name of GUIDE_PARTS) if (!guide.parts[name]) p.push(`no ## ${name}`);
  return p;
}
