/** Retain a safe response for callers of the retired Notion queue. */
export async function processNextPostlyQueueItem() {
  return { status: 'skipped', called_publish: false, reason: 'confirmation_required' };
}
