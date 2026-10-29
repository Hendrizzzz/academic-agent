// Process-only fault injection. Never staged or configured by production code.
import { DatabaseSync } from 'node:sqlite';
const exec = DatabaseSync.prototype.exec;
DatabaseSync.prototype.exec = function(sql) {
  if (sql === 'ROLLBACK') throw new Error('SYNTHETIC_ROLLBACK_FAILURE');
  return exec.call(this, sql);
};
