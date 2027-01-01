import { APP_TIMEZONE } from '@questlog/shared';

/**
 * Returns date string YYYY-MM-DD in America/Bogota timezone
 */
export function getBogotaDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date); // YYYY-MM-DD
}

/**
 * Returns time string HH:mm in America/Bogota timezone
 */
export function getBogotaTimeString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return formatter.format(date);
}

/**
 * Returns weekday (0 = Sunday .. 6 = Saturday) in America/Bogota timezone
 */
export function getBogotaWeekday(date: Date = new Date()): number {
  const dateStr = getBogotaDateString(date);
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
}

/**
 * Returns hour (0..23) in America/Bogota timezone
 */
export function getBogotaHour(date: Date = new Date()): number {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    hour: '2-digit',
    hour12: false,
  });
  return Number(formatter.format(date));
}

/**
 * Returns ISO week key like "2027-W01" in America/Bogota timezone
 */
export function getBogotaWeekKey(date: Date = new Date()): string {
  const dateStr = getBogotaDateString(date);
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Returns difference in calendar days between two YYYY-MM-DD strings (b - a)
 */
export function diffCalendarDays(dateStrA: string, dateStrB: string): number {
  const [ya, ma, da] = dateStrA.split('-').map(Number);
  const [yb, mb, db] = dateStrB.split('-').map(Number);
  const msA = Date.UTC(ya, ma - 1, da);
  const msB = Date.UTC(yb, mb - 1, db);
  return Math.round((msB - msA) / 86400000);
}
