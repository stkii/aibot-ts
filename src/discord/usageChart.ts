import type { UsageChartBucket } from '../features/usage/usageReports';

const BAR_WIDTH = 20;
/* Partial blocks from 1/8 to 7/8 of a character, so short bars still show. */
const PARTIAL_BLOCKS = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉'];

function bar(value: number, max: number): string {
  if (max === 0 || value === 0) return '';
  const eighths = Math.max(1, Math.round((value / max) * BAR_WIDTH * 8));
  return '█'.repeat(Math.floor(eighths / 8)) + (PARTIAL_BLOCKS[eighths % 8] ?? '');
}

/**
 * Draws a horizontal bar chart of tokens per bucket, for a code block.
 * The bucket still in progress is marked with `*`.
 * @param buckets - Buckets in order
 */
export function renderUsageChart(buckets: UsageChartBucket[]): string {
  const max = Math.max(0, ...buckets.map((b) => b.totalTokens));
  const labelWidth = Math.max(0, ...buckets.map((b) => b.label.length));

  return buckets
    .map((b) => {
      const label = b.label.padStart(labelWidth);
      const value = `${b.totalTokens.toLocaleString('ja-JP')}${b.current ? ' *' : ''}`;
      return `${label} │${bar(b.totalTokens, max).padEnd(BAR_WIDTH)} ${value}`;
    })
    .join('\n');
}
