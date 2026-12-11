import { archiveRetentionService, purgeExpiredActivityLogs } from '../services';
import { runJobs } from './run-job';

async function purgeExpiredArchives() {
  const result = await archiveRetentionService.purgeExpiredArchives();
  if (result.failed > 0) {
    throw new Error(`Archive cleanup reported ${result.failed} failed item(s).`);
  }
  return result;
}

void runJobs('Daily library jobs', [
  { name: 'expired archives', run: purgeExpiredArchives },
  { name: 'inactive users', run: () => archiveRetentionService.archiveInactiveUsers() },
  { name: 'activity-log retention', run: () => purgeExpiredActivityLogs() },
]);
