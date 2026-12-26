import { extractOutlineCards } from './outline-cards.mjs';
import { extractChapterDecks } from './chapter-decks.mjs';
import { extractDeckPages } from './deck-pages.mjs';
import { extractLinked } from './linked.mjs';
import { extractTaskFiles } from './tasks.mjs';

const extractors = { 'outline-cards': extractOutlineCards, 'chapter-decks': extractChapterDecks, 'deck-pages': extractDeckPages, linked: extractLinked };

export function extractSections(repoDir, course) {
  const run = extractors[course.extractor];
  if (!run) throw new Error(`${course.id}: unknown extractor ${course.extractor}`);
  return run(repoDir, course);
}

export const extractTasks = extractTaskFiles;
