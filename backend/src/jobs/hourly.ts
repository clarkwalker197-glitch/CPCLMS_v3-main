import { notificationService, transactionService } from '../services';
import { runJobs } from './run-job';

void runJobs('Hourly library jobs', [
  { name: 'due-date reminders', run: () => notificationService.sendDueDateReminders() },
  { name: 'overdue transactions', run: () => transactionService.checkOverdueTransactions() },
]);
