import type { UsageDao, UsageKind } from '../../db/dao';
import { logger } from '../../logger';

export interface UsageEvent {
  guildId: string;
  /** User the work was done for, or null for work no user asked for. */
  userId: string | null;
  kind: UsageKind;
  inputTokens: number;
  outputTokens: number;
}

/** Records the tokens each API call used. */
export interface UsageRecorder {
  /** Never throws: a failure to record is logged so the reply still goes out. */
  record(event: UsageEvent): void;
}

export function createUsageRecorder(deps: { usage: UsageDao }): UsageRecorder {
  return {
    record(event) {
      try {
        deps.usage.add({ ...event, createdAt: new Date() });
      } catch (error) {
        logger.error('usage.record_failed', { ...event, error });
      }
    },
  };
}
