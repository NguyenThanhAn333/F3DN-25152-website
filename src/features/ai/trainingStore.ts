import type { TrainingCategory, TrainingEntry } from './types';

export const TRAINING_STORAGE_KEY = 'f3dn_ftc_ai_training_v1';
export const TRAINING_CHANNEL_NAME = 'f3dn_ftc_ai_sync_v1';
const TAB_INSTANCE_ID = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

const VALID_CATEGORIES = new Set<TrainingCategory>([
  'rules',
  'hardware',
  'programming',
  'strategy',
  'team',
  'custom',
]);

const AUTO_TAG_RULES: Array<{ pattern: RegExp; tag: string }> = [
  { pattern: /\b(pid|pidf|feedforward|controller)\b/i, tag: 'PIDF' },
  { pattern: /\b(mecanum|drivetrain|strafe|omni|wheel)\b/i, tag: 'Drivetrain' },
  { pattern: /\b(odometry|dead\s*wheel|road\s*runner|pedro)\b/i, tag: 'Autonomous' },
  { pattern: /\b(apriltag|vision|camera|webcam|limelight|opencv)\b/i, tag: 'Vision' },
  { pattern: /\b(control\s*hub|expansion\s*hub|driver\s*hub|rev|gobilda|servo|motor|battery)\b/i, tag: 'Hardware' },
  { pattern: /\b(inspire|think|connect|innovate|motivate|design|portfolio|judge)\b/i, tag: 'Awards' },
  { pattern: /\b(auto|autonomous|teleop|endgame|inspection|penalty|foul|rule|luat|luật)\b/i, tag: 'Rules' },
  { pattern: /\b(f3dn|25152|da\s*nang|đà\s*nẵng|fanroc|fpt)\b/i, tag: 'F3DN #25152' },
  { pattern: /\b(decode|into\s*the\s*deep|centerstage|powerplay)\b/i, tag: 'Season' },
];

export function createEntryId(): string {
  return `trn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function extractAutoTags(text: string, existing: string[] = []): string[] {
  const tags = new Set(existing.map((t) => t.trim()).filter(Boolean));
  for (const rule of AUTO_TAG_RULES) {
    if (rule.pattern.test(text)) {
      tags.add(rule.tag);
    }
  }
  return Array.from(tags).slice(0, 6);
}

export function normalizeCategory(value: unknown, fallback: TrainingCategory = 'custom'): TrainingCategory {
  if (typeof value === 'string' && VALID_CATEGORIES.has(value as TrainingCategory)) {
    return value as TrainingCategory;
  }
  return fallback;
}

export function sanitizeTrainingEntry(raw: unknown, fallbackSource: TrainingEntry['source'] = 'import'): TrainingEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const answer = typeof obj.answer === 'string' ? obj.answer.trim() : typeof obj.content === 'string' ? obj.content.trim() : '';
  const question = typeof obj.question === 'string' ? obj.question.trim() : '';
  const titleRaw = typeof obj.title === 'string' ? obj.title.trim() : question;
  const title = titleRaw || answer.split(/[\n.!?]/)[0]?.trim().slice(0, 80) || '';

  if (!title || !answer) return null;

  const now = new Date().toISOString();
  const rawTags = Array.isArray(obj.tags)
    ? obj.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    : [];

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : createEntryId(),
    title: title.slice(0, 140),
    question: (question || title).slice(0, 260),
    answer: answer.slice(0, 6000),
    category: normalizeCategory(obj.category, 'custom'),
    tags: extractAutoTags(`${title} ${question} ${answer}`, rawTags),
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : now,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : now,
    source:
      obj.source === 'user' || obj.source === 'bulk' || obj.source === 'import'
        ? obj.source
        : fallbackSource,
  };
}

export function loadTrainingEntries(): TrainingEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TRAINING_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => sanitizeTrainingEntry(item, 'user'))
      .filter((item): item is TrainingEntry => item !== null);
  } catch {
    return [];
  }
}

function broadcastTrainingUpdate(entries: TrainingEntry[]): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(TRAINING_CHANNEL_NAME);
    channel.postMessage({ type: 'training-updated', senderId: TAB_INSTANCE_ID, entries });
    channel.close();
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts
  }
}

export function saveTrainingEntries(entries: TrainingEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TRAINING_STORAGE_KEY, JSON.stringify(entries));
    broadcastTrainingUpdate(entries);
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function subscribeTrainingSync(onUpdate: (entries: TrainingEntry[]) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(TRAINING_CHANNEL_NAME);
      channel.onmessage = (event: MessageEvent) => {
        const payload = event.data as { type?: string; senderId?: string; entries?: unknown } | null;
        if (payload?.senderId === TAB_INSTANCE_ID) return;
        if (payload?.type === 'training-updated' && Array.isArray(payload.entries)) {
          const valid = payload.entries
            .map((item) => sanitizeTrainingEntry(item, 'user'))
            .filter((item): item is TrainingEntry => item !== null);
          onUpdate(valid);
        }
      };
    } catch {
      channel = null;
    }
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key === TRAINING_STORAGE_KEY) {
      onUpdate(loadTrainingEntries());
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    window.removeEventListener('storage', onStorage);
    if (channel) {
      try {
        channel.close();
      } catch {
        // noop
      }
    }
  };
}

/**
 * Smart bulk parser for FTC rules, game manual notes, or Q&A pairs.
 * Supports:
 * 1) Q: ... / A: ... or Hỏi: ... / Đáp: ...
 * 2) Markdown headings (# Title \n Body)
 * 3) Blank-line separated notes/paragraphs
 */
export function parseBulkTrainingText(
  rawText: string,
  defaultCategory: TrainingCategory = 'rules'
): TrainingEntry[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const now = new Date().toISOString();
  const results: TrainingEntry[] = [];

  // Mode 1: Q:/A: or Hỏi:/Đáp: blocks (supports optional blank lines between Q and A)
  const qaPattern =
    /(?:^|\n+)(?:Q|Question|Hỏi|Câu hỏi)\s*[:\-]\s*(.+?)\s*\n+(?:A|Answer|Đáp|Trả lời)\s*[:\-]\s*([\s\S]+?)(?=\n+(?:Q|Question|Hỏi|Câu hỏi)\s*[:\-]|$)/gi;
  let qaMatch: RegExpExecArray | null = qaPattern.exec(normalized);
  while (qaMatch) {
    const q = qaMatch[1].trim();
    const a = qaMatch[2].trim();
    if (q && a) {
      results.push({
        id: createEntryId(),
        title: q.slice(0, 120),
        question: q.slice(0, 260),
        answer: a.slice(0, 6000),
        category: defaultCategory,
        tags: extractAutoTags(`${q} ${a}`),
        createdAt: now,
        updatedAt: now,
        source: 'bulk',
      });
    }
    qaMatch = qaPattern.exec(normalized);
  }
  if (results.length > 0) return results;

  // Mode 2: Markdown heading sections
  if (/^#{1,3}\s+.+/m.test(normalized)) {
    const sections = normalized.split(/(?=^#{1,3}\s+)/m).map((s) => s.trim()).filter(Boolean);
    for (const section of sections) {
      const lines = section.split('\n');
      const heading = lines[0].replace(/^#{1,3}\s+/, '').trim();
      const body = lines.slice(1).join('\n').trim();
      if (heading && body) {
        results.push({
          id: createEntryId(),
          title: heading.slice(0, 120),
          question: heading.slice(0, 260),
          answer: body.slice(0, 6000),
          category: defaultCategory,
          tags: extractAutoTags(`${heading} ${body}`),
          createdAt: now,
          updatedAt: now,
          source: 'bulk',
        });
      }
    }
    if (results.length > 0) return results;
  }

  // Mode 3: Paragraph / blank-line separated chunks
  const blocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length >= 4);

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    let title = '';
    let answer = block;

    if (lines.length >= 2 && lines[0].length <= 120) {
      title = lines[0].replace(/^[-*•\d.)]+\s*/, '').trim();
      answer = lines.slice(1).join('\n').trim() || block;
    } else {
      const colonIdx = block.indexOf(':');
      if (colonIdx >= 2 && colonIdx < 90) {
        title = block.slice(0, colonIdx).replace(/^[-*•\d.)]+\s*/, '').trim();
        answer = block.slice(colonIdx + 1).trim();
      } else {
        title = block.split(/[.!?]/)[0]?.trim().slice(0, 96) || block.slice(0, 96);
      }
    }

    if (title && answer) {
      results.push({
        id: createEntryId(),
        title: title.slice(0, 120),
        question: title.slice(0, 260),
        answer: answer.slice(0, 6000),
        category: defaultCategory,
        tags: extractAutoTags(`${title} ${answer}`),
        createdAt: now,
        updatedAt: now,
        source: 'bulk',
      });
    }
  }

  return results;
}

export interface TrainingExportBundle {
  schema: 'f3dn-ftc-ai-training-v1';
  exportedAt: string;
  count: number;
  entries: TrainingEntry[];
}

export function exportTrainingJson(entries: TrainingEntry[]): string {
  const bundle: TrainingExportBundle = {
    schema: 'f3dn-ftc-ai-training-v1',
    exportedAt: new Date().toISOString(),
    count: entries.length,
    entries,
  };
  return JSON.stringify(bundle, null, 2);
}

export function parseImportedTrainingJson(jsonText: string): {
  entries: TrainingEntry[];
  error?: string;
} {
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    let rawList: unknown[] = [];

    if (Array.isArray(parsed)) {
      rawList = parsed;
    } else if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as Record<string, unknown>).entries)
    ) {
      rawList = (parsed as Record<string, unknown>).entries as unknown[];
    } else {
      return { entries: [], error: 'JSON must be an array or contain an "entries" array.' };
    }

    const entries = rawList
      .map((item) => sanitizeTrainingEntry(item, 'import'))
      .filter((item): item is TrainingEntry => item !== null);

    if (entries.length === 0) {
      return { entries: [], error: 'No valid training entries found in JSON.' };
    }

    return { entries };
  } catch (err) {
    return {
      entries: [],
      error: err instanceof Error ? err.message : 'Invalid JSON format.',
    };
  }
}

export function mergeTrainingEntries(
  existing: TrainingEntry[],
  incoming: TrainingEntry[]
): TrainingEntry[] {
  const bySignature = new Map<string, TrainingEntry>();
  for (const item of existing) {
    bySignature.set(`${item.title.toLowerCase()}::${item.answer.toLowerCase().slice(0, 80)}`, item);
  }
  const merged = [...existing];
  for (const item of incoming) {
    const sig = `${item.title.toLowerCase()}::${item.answer.toLowerCase().slice(0, 80)}`;
    if (!bySignature.has(sig)) {
      bySignature.set(sig, item);
      merged.unshift(item);
    }
  }
  return merged;
}
