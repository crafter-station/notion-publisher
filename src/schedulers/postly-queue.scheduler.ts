import { env } from '../config/env';

// Rows from the old Notion queue have no confirmation or frozen delivery target.
export function startPostlyQueueScheduler() {
  if (env.POSTLY_QUEUE_ENABLED) {
    console.warn('[POSTLY-QUEUE] Legacy queue disabled. Confirm scheduled publications in Open Publisher.');
  }
}
