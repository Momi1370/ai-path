export const STORAGE_KEY = 'aipath.v1';
export const NEW_PER_DAY = [3, 5, 10, 15];
export const VOICES = ['heart', 'emma'];
export const RATES = [0.85, 1, 1.15, 1.3, 1.5, 1.75];

export function defaultState() {
  return {
    version: 1,
    tasks: {},         // plan item id -> true
    watched: {},       // YouTube id -> true / false (overrides the status in the video index)
    cards: {},         // card id -> FSRS card
    log: {},           // YYYY-MM-DD -> { reviews, fresh }
    read: {},          // chapter or appendix id -> true
    scroll: {},        // chapter or appendix id -> 0..1, how far you read
    last: '',          // the page you read last, e.g. "ch-9"
    audioPos: {},      // chapter number -> sentence where the voice stopped
    courses: { read: {}, checks: {}, exams: {}, tasks: {} }, // see migrate(): keys are "<course>/<section>", "<course>/<task>" or "<course>"
    practicals: {},    // course id -> { ticked: { rubric item id: true }, at }
    proof: { name: '', entries: {} }, // entries: course id -> { link, result, cv }, as typed
    settings: { newPerDay: 10, fontScale: 1, voice: 'heart', rate: 1, farsi: false },
  };
}

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const mapOf = (v, ok) => (isObject(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => ok(x))) : {});

// Keeps every saved field that has the right shape and resets only the broken ones,
// so a damaged save or an odd backup never stops the app from starting.
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isExam = (x) => isObject(x) && isNum(x.best) && isNum(x.total) && typeof x.passed === 'boolean';
const text = (v) => (typeof v === 'string' ? v : '');
const mapValues = (map, fn) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, fn(v)]));

const migratePracticals = (raw) => mapValues(mapOf(raw, (x) => isObject(x) && isObject(x.ticked) && typeof x.at === 'string'), (x) => ({ ticked: mapOf(x.ticked, (t) => t === true), at: x.at }));
const migrateProof = (raw) => ({ name: text(raw?.name), entries: mapValues(mapOf(raw?.entries, isObject), (e) => ({ link: text(e.link), result: text(e.result), cv: text(e.cv) })) });
function migrateCourses(raw) {
  const c = isObject(raw) ? raw : {};
  return {
    read: mapOf(c.read, (x) => typeof x === 'string'),                                    // section -> source hash when it was marked read
    checks: mapOf(c.checks, (x) => isObject(x) && isNum(x.score) && isNum(x.total) && typeof x.at === 'string'),
    exams: Object.fromEntries(Object.entries(mapOf(c.exams, (x) => isExam(x) && typeof x.at === 'string'))
      .map(([id, { bank, ...exam }]) => [id, isExam(bank) ? { ...exam, bank } : exam])),
    tasks: mapOf(c.tasks, (x) => x === true),
  };
}

export function migrate(raw) {
  const base = defaultState();
  if (!isObject(raw) || raw.version !== 1) return base;
  const s = isObject(raw.settings) ? raw.settings : {};
  return {
    version: 1,
    tasks: mapOf(raw.tasks, (x) => x === true),
    watched: mapOf(raw.watched, (x) => typeof x === 'boolean'),
    cards: mapOf(raw.cards, (x) => isObject(x) && typeof x.due === 'string'),
    log: mapOf(raw.log, (x) => isObject(x) && Number.isInteger(x.reviews) && Number.isInteger(x.fresh)),
    read: mapOf(raw.read, (x) => x === true),
    scroll: mapOf(raw.scroll, (x) => typeof x === 'number' && x >= 0 && x <= 1),
    last: typeof raw.last === 'string' ? raw.last : '',
    audioPos: mapOf(raw.audioPos, (x) => Number.isInteger(x) && x >= 0),
    courses: migrateCourses(raw.courses),
    practicals: migratePracticals(raw.practicals),
    proof: migrateProof(raw.proof),
    settings: {
      newPerDay: NEW_PER_DAY.includes(s.newPerDay) ? s.newPerDay : base.settings.newPerDay,
      fontScale: typeof s.fontScale === 'number' && s.fontScale >= 0.85 && s.fontScale <= 1.6 ? s.fontScale : 1,
      voice: VOICES.includes(s.voice) ? s.voice : 'heart',
      rate: RATES.includes(s.rate) ? s.rate : 1,
      farsi: s.farsi === true,
    },
  };
}

export function createStore(storage) {
  let available = true;
  try {
    const probe = `${STORAGE_KEY}.probe`;
    storage.setItem(probe, '1');
    storage.removeItem(probe);
  } catch { available = false; }
  return {
    available,
    load() {
      if (!available) return defaultState();
      try { return migrate(JSON.parse(storage.getItem(STORAGE_KEY))); } catch { return defaultState(); }
    },
    save(state) {
      if (!available) return false;
      try { storage.setItem(STORAGE_KEY, JSON.stringify(state)); return true; } catch { return false; }
    },
  };
}

export const buildBackup = (state, now = new Date()) => JSON.stringify({ app: 'ai-path', version: 1, exportedAt: now.toISOString(), state });

export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('This is not an AI Path backup file.'); }
  if (data?.app !== 'ai-path' || data.version !== 1 || !isObject(data.state)) throw new Error('This is not an AI Path backup file.');
  return migrate(data.state);
}

export const localDate = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
