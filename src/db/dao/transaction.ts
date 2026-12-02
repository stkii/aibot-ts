import type { DatabaseSync } from 'node:sqlite';

/**
 * Runs the callback inside a transaction, rolling back if it throws.
 * @param db - Database connection
 * @param fn - Work to run atomically
 * @returns The callback's return value
 */
export function transaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
