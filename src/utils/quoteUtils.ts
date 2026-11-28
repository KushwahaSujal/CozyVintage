import personalQuotesRaw from '../data/personalQuotes.json';
import type { DailyWisdomQuote } from '../types';

export const PERSONAL_QUOTES: DailyWisdomQuote[] = personalQuotesRaw as DailyWisdomQuote[];

interface DailyQuoteDeckState {
  date: string;
  ids: string[];
  usedIds: string[];
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Returns 10 random quotes for the given IST date (YYYY-MM-DD), persisting
 * today's batch and tracking already-shown IDs so quotes do not repeat
 * across consecutive days until the entire pool is cycled.
 */
export function getDailyQuotesBatch(
  allQuotes: DailyWisdomQuote[],
  dateStr: string,
  count: number = 10,
  userId?: string
): DailyWisdomQuote[] {
  if (allQuotes.length === 0) return [];

  const targetCount = Math.min(count, allQuotes.length);
  const byId = new Map(allQuotes.map((q) => [q.id, q]));
  const storageKey = `cozy_daily_quotes_v1_${userId || 'default'}`;

  let saved: DailyQuoteDeckState | null = null;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DailyQuoteDeckState>;
      if (
        typeof parsed.date === 'string' &&
        Array.isArray(parsed.ids) &&
        Array.isArray(parsed.usedIds)
      ) {
        saved = {
          date: parsed.date,
          ids: parsed.ids,
          usedIds: parsed.usedIds,
        };
      }
    }
  } catch {
    saved = null;
  }

  if (saved && saved.date === dateStr) {
    const existing = saved.ids
      .map((id) => byId.get(id))
      .filter((q): q is DailyWisdomQuote => Boolean(q));
    if (existing.length === targetCount) {
      return existing;
    }
  }

  let usedSet = new Set(saved?.usedIds ?? []);
  let remaining = allQuotes.filter((q) => !usedSet.has(q.id));

  if (remaining.length < targetCount) {
    usedSet = new Set();
    remaining = allQuotes;
  }

  const picked = shuffleArray(remaining).slice(0, targetCount);
  const pickedIds = picked.map((q) => q.id);
  const nextUsedIds = [...usedSet, ...pickedIds];

  try {
    const nextState: DailyQuoteDeckState = {
      date: dateStr,
      ids: pickedIds,
      usedIds: nextUsedIds,
    };
    localStorage.setItem(storageKey, JSON.stringify(nextState));
  } catch {
    // Non-fatal if localStorage is unavailable
  }

  return picked;
}
