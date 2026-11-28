import type { HabitItem } from '../types';

const IST_TIMEZONE = 'Asia/Kolkata';
const MS_PER_DAY = 86_400_000;

interface ParsedDate {
  year: number;
  month: number;
  day: number;
}

/**
 * Returns today's calendar date in Asia/Kolkata (YYYY-MM-DD).
 */
export function getTodayISTDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
  }).format(new Date());
}

/**
 * Strictly parses a YYYY-MM-DD string into calendar parts, or null if invalid.
 */
export function parseYYYYMMDD(dateStr: string): ParsedDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/**
 * Computes the 1-based challenge day from startDate to today in Asia/Kolkata,
 * clamped between 1 and durationDays.
 */
export function calculateChallengeDay(
  startDate: string,
  durationDays: number,
  todayDateStr: string = getTodayISTDate()
): number {
  const safeDuration = Math.max(1, Math.floor(durationDays || 1));
  const parsedStart = parseYYYYMMDD(startDate);
  const parsedToday = parseYYYYMMDD(todayDateStr);

  if (!parsedStart || !parsedToday) {
    return 1;
  }

  const startUtcMs = Date.UTC(parsedStart.year, parsedStart.month - 1, parsedStart.day);
  const todayUtcMs = Date.UTC(parsedToday.year, parsedToday.month - 1, parsedToday.day);
  const diffDays = Math.floor((todayUtcMs - startUtcMs) / MS_PER_DAY) + 1;

  return Math.min(safeDuration, Math.max(1, diffDays));
}

/**
 * Adds a whole number of calendar days to a YYYY-MM-DD string without DST drift.
 */
export function addDaysToDateString(dateStr: string, offsetDays: number): string {
  const parsed = parseYYYYMMDD(dateStr);
  if (!parsed) return dateStr;

  const target = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + offsetDays));
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, '0');
  const d = String(target.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats a YYYY-MM-DD date string as a short label (e.g., "Nov 28").
 */
export function formatShortDate(dateStr: string): string {
  const parsed = parseYYYYMMDD(dateStr);
  if (!parsed) return dateStr;

  const utc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(utc);
}

/**
 * Checks whether a habit is scheduled on a specific YYYY-MM-DD calendar date.
 */
export function isHabitScheduledOnDate(habit: HabitItem, dateStr: string): boolean {
  const parsedDate = parseYYYYMMDD(dateStr);
  if (!parsedDate) return true;

  if (habit.startsOn) {
    const parsedStart = parseYYYYMMDD(habit.startsOn);
    if (parsedStart && dateStr < habit.startsOn) {
      return false;
    }
  }

  const utcDate = new Date(Date.UTC(parsedDate.year, parsedDate.month - 1, parsedDate.day));
  const dayOfWeek = utcDate.getUTCDay(); // 0=Sun..6=Sat

  if (habit.frequency === 'weekdays') {
    return dayOfWeek >= 1 && dayOfWeek <= 5;
  }

  if (habit.frequency === 'custom') {
    if (habit.selectedDays && habit.selectedDays.length > 0) {
      return habit.selectedDays.includes(dayOfWeek);
    }

    if (habit.intervalDays && habit.intervalDays > 1 && habit.startsOn) {
      const parsedStart = parseYYYYMMDD(habit.startsOn);
      if (parsedStart) {
        const startMs = Date.UTC(parsedStart.year, parsedStart.month - 1, parsedStart.day);
        const targetMs = Date.UTC(parsedDate.year, parsedDate.month - 1, parsedDate.day);
        const diffDays = Math.floor((targetMs - startMs) / MS_PER_DAY);
        return diffDays >= 0 && diffDays % habit.intervalDays === 0;
      }
    }
  }

  return true;
}
