import type { Job } from './recruitment-api.service';

export function isJobExpired(job: Pick<Job, 'applicationDeadline'>, now = Date.now()): boolean {
  if (!job.applicationDeadline) return false;
  const deadline = new Date(job.applicationDeadline);
  if (Number.isNaN(deadline.getTime())) return false;

  let expiresAt = deadline.getTime();
  if (
    deadline.getUTCHours() === 0 &&
    deadline.getUTCMinutes() === 0 &&
    deadline.getUTCSeconds() === 0 &&
    deadline.getUTCMilliseconds() === 0
  ) {
    expiresAt += 24 * 60 * 60 * 1000;
  }
  return expiresAt <= now;
}

export function formatSalaryRange(job: Pick<Job, 'salaryMin' | 'salaryMax'>): string | null {
  if (job.salaryMin === undefined && job.salaryMax === undefined) return null;
  const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
  if (job.salaryMin !== undefined && job.salaryMax !== undefined) {
    return `${format.format(job.salaryMin)} – ${format.format(job.salaryMax)}`;
  }
  if (job.salaryMin !== undefined) return `From ${format.format(job.salaryMin)}`;
  if (job.salaryMax !== undefined) return `Up to ${format.format(job.salaryMax)}`;
  return null;
}
