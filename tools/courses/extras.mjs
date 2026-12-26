// Two files that belong to the whole track, not to one course:
//   courses/ideas.md     short explanations (what, how, example) shown at the top of Notes
//   courses/videos.json  YouTube videos per course, shown in Watch
import { renderCourseInline } from './render.mjs';

const FIELDS = ['what', 'how', 'example'];
const slug = (s) => s.toLowerCase().replace(/\([^)]*\)/g, '').replace(/@/g, '-at-').replace(/\^/g, '-hat-').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// "# Group title | group-id", "## Idea title", then one line each for lesson:, What:, How: and Example:.
export function parseIdeas(md) {
  const groups = [];
  let idea = null;
  for (const line of md.split('\n')) {
    const group = /^# (.+?) \| ([a-z0-9-]+)\s*$/.exec(line), title = /^## (.+)$/.exec(line), field = /^(lesson|What|How|Example): (.+)$/.exec(line);
    if (group) { groups.push({ id: group[2], title: group[1], ideas: [] }); idea = null; }
    else if (title) {
      if (!groups.length) throw new Error(`ideas.md: "${title[1]}" stands before the first group`);
      idea = { id: slug(title[1]), title: title[1].trim(), lesson: '', what: '', how: '', example: '' };
      groups.at(-1).ideas.push(idea);
    } else if (field && idea) idea[field[1].toLowerCase()] = field[2].trim();
    else if (line.trim()) throw new Error(`ideas.md: cannot read the line "${line.slice(0, 60)}"`);
  }
  return groups;
}

// lessons: Map of "course/section" -> lesson title
export function buildIdeas(md, lessons) {
  const problems = [], search = [], seen = new Set();
  const groups = parseIdeas(md).map((g) => ({
    ...g,
    ideas: g.ideas.map(({ lesson, ...idea }) => {
      const [course, section] = lesson.split('/'), words = FIELDS.map((f) => idea[f]).join(' ').split(/\s+/).length;
      if (seen.has(idea.id)) problems.push(`ideas.md: "${idea.title}" is there twice`);
      seen.add(idea.id);
      for (const f of FIELDS) if (!idea[f]) problems.push(`ideas.md: "${idea.title}" has no ${f}`);
      if (words > 170) problems.push(`ideas.md: "${idea.title}" has ${words} words (at most 170, these are short explanations)`);
      if (!lessons.has(lesson)) problems.push(`ideas.md: "${idea.title}" points at an unknown lesson "${lesson}"`);
      search.push({ idea: idea.id, group: g.id, groupTitle: g.title, id: '', title: idea.title, text: FIELDS.map((f) => idea[f]).join(' ').replace(/`/g, '') });
      return { id: idea.id, title: idea.title, course, section, lesson: lessons.get(lesson) ?? '', ...Object.fromEntries(FIELDS.map((f) => [f, renderCourseInline(idea[f])])) };
    }),
  }));
  for (const g of groups) if (!g.ideas.length) problems.push(`ideas.md: the group "${g.title}" is empty`);
  return { data: { groups }, search, problems };
}

export function buildVideos(source, courses, lessons) {
  const problems = [], seen = new Set();
  for (const id of Object.keys(source.courses)) if (!courses.some((c) => c.id === id)) problems.push(`videos.json: unknown course ${id}`);
  const out = courses.filter((c) => source.courses[c.id]?.length).map((c) => ({
    id: c.id, title: c.title,
    videos: source.courses[c.id].map((v) => {
      if (!/^[\w-]{11}$/.test(v.id ?? '')) problems.push(`videos.json: "${v.title}" has a bad id`);
      if (seen.has(v.id)) problems.push(`videos.json: ${v.id} is there twice`);
      seen.add(v.id);
      for (const k of ['title', 'source', 'why']) if (!v[k]?.trim()) problems.push(`videos.json: ${v.id} has no ${k}`);
      if (!/^(\d+:)?\d{1,2}:\d{2}$/.test(v.duration ?? '')) problems.push(`videos.json: ${v.id} has no duration`);
      if (!lessons.has(`${c.id}/${v.lesson}`)) problems.push(`videos.json: ${v.id} points at an unknown lesson "${v.lesson}"`);
      return { id: v.id, title: v.title, source: v.source, duration: v.duration, year: v.year, why: v.why, section: v.lesson, lesson: lessons.get(`${c.id}/${v.lesson}`) ?? '' };
    }),
  }));
  return { data: { courses: out }, problems };
}
