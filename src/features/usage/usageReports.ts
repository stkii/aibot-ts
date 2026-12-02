import type { UsageDao, UsageKind, UsageTotal, UserUsage } from '../../db/dao';
import { periodRange, type UsagePeriod } from './usagePeriod';

export type { UsageTotal, UserUsage } from '../../db/dao';

const TOP_USER_LIMIT = 5;
const KINDS: readonly UsageKind[] = ['chat', 'embedding'];

export interface UsageChartBucket {
  label: string;
  totalTokens: number;
  /** Whether the bucket is still in progress. */
  current: boolean;
}

export interface UsageReport {
  period: UsagePeriod;
  since: Date;
  /** Tokens per hour or day across the whole period, including buckets still to come. */
  buckets: UsageChartBucket[];
  /** One entry per kind, zero when unused. */
  totals: UsageTotal[];
  /** Users with the most requests in the period. */
  topUsers: UserUsage[];
}

/** Summarizes a guild's token usage for server administrators. */
export interface UsageReports {
  build(guildId: string, period: UsagePeriod): UsageReport;
}

export function createUsageReports(deps: { usage: UsageDao; now?: () => Date }): UsageReports {
  const now = deps.now ?? (() => new Date());

  return {
    build(guildId, period) {
      const range = periodRange(period, now());
      const tokens = new Map(
        deps.usage
          .tokensByBucket(guildId, range.since, range.bucketMs)
          .map((b) => [b.index, b.totalTokens]),
      );
      const totals = new Map(deps.usage.totalsByKind(guildId, range.since).map((t) => [t.kind, t]));

      return {
        period,
        since: range.since,
        buckets: range.labels.map((label, i) => ({
          label,
          totalTokens: tokens.get(i) ?? 0,
          current: i === range.currentIndex,
        })),
        totals: KINDS.map(
          (kind) => totals.get(kind) ?? { kind, requests: 0, inputTokens: 0, outputTokens: 0 },
        ),
        topUsers: deps.usage.topUsers(guildId, range.since, TOP_USER_LIMIT),
      };
    },
  };
}
