import { prisma } from '../config';

export async function runJobs(
  name: string,
  tasks: Array<{ name: string; run: () => Promise<unknown> }>,
): Promise<void> {
  try {
    const results = await Promise.allSettled(tasks.map(({ run }) => run()));
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        console.info(`${name}: ${tasks[index].name} completed:`, result.value);
      } else {
        console.error(`${name}: ${tasks[index].name} failed:`, result.reason);
        process.exitCode = 1;
      }
    });
  } finally {
    try {
      await prisma.$disconnect();
    } catch (error) {
      console.error(`Failed to disconnect after ${name}:`, error);
      process.exitCode = 1;
    }
  }
}
