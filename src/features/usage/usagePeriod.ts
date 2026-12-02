export type UsagePeriod = 'today' | 'week' | 'month';

export const USAGE_PERIODS: readonly UsagePeriod[] = ['today', 'week', 'month'];

export interface PeriodRange {
  /** Start of the period. */
  since: Date;
  /** Width of one bucket in the chart. */
  bucketMs: number;
  /** One label per bucket, in order. */
  labels: string[];
  /** Bucket that contains the current time. */
  currentIndex: number;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/* Japan has no daylight saving time, so its offset from UTC is fixed. */
const JST_OFFSET_MS = 9 * HOUR_MS;
const WEEKDAYS = ['月', '火', '水', '木', '金', '土', '日'];

/** Midnight in Japan of the day `daysAgo` days before the Japanese date of `now`. */
function jstMidnight(now: Date, daysAgo = 0): number {
  const jst = new Date(now.getTime() + JST_OFFSET_MS);
  return (
    Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), jst.getUTCDate() - daysAgo) - JST_OFFSET_MS
  );
}

/**
 * Works out the time range and chart buckets of a period in Japan time:
 * today by the hour, this week (from Monday) by the day, and this month by the day.
 * @param period - Period to show
 * @param now - Current time
 */
export function periodRange(period: UsagePeriod, now: Date): PeriodRange {
  const jst = new Date(now.getTime() + JST_OFFSET_MS);
  let since: number;
  let bucketMs: number;
  let labels: string[];

  switch (period) {
    case 'today':
      since = jstMidnight(now);
      bucketMs = HOUR_MS;
      labels = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}時`);
      break;
    case 'week': {
      const daysSinceMonday = (jst.getUTCDay() + 6) % 7;
      since = jstMidnight(now, daysSinceMonday);
      bucketMs = DAY_MS;
      labels = WEEKDAYS.map((day, i) => {
        const date = new Date(since + i * DAY_MS + JST_OFFSET_MS);
        return `${date.getUTCMonth() + 1}/${date.getUTCDate()}(${day})`;
      });
      break;
    }
    case 'month': {
      since = jstMidnight(now, jst.getUTCDate() - 1);
      bucketMs = DAY_MS;
      const days = new Date(Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth() + 1, 0)).getUTCDate();
      labels = Array.from({ length: days }, (_, i) => `${i + 1}日`);
      break;
    }
  }

  return {
    since: new Date(since),
    bucketMs,
    labels,
    currentIndex: Math.floor((now.getTime() - since) / bucketMs),
  };
}
