import type { Run } from '../components/dispatch-ui';

export function groupCampaigns(runs: readonly Run[], connector = '') {
  const byDraft = new Map<string, Run[]>();
  for (const run of runs) {
    const items = connector
      ? run.items.filter((item) => item.connectorId === connector)
      : run.items;
    if (connector && !items.length) continue;
    const group = byDraft.get(run.draftId) ?? [];
    group.push(connector ? { ...run, items } : run);
    byDraft.set(run.draftId, group);
  }

  return Array.from(byDraft, ([draftId, group]) => {
    const channels = new Set<string>();
    let itemCount = 0;
    let ready = 0;
    let preflightIssues = 0;
    let approved = 0;
    let pending = 0;
    let firstScheduledAt: string | null = null;
    let lastScheduledAt: string | null = null;

    for (const run of group) {
      if (run.status === 'canceled') continue;
      for (const item of run.items) {
        channels.add(item.channelId);
        itemCount++;
        if (item.status === 'dry_run_ready') ready++;
        if (item.a3Status === 'approved_once') approved++;
        if (item.a3Status === 'pending') pending++;
        const media = item.diagnostics?.mediaPreflight?.status;
        const caption = item.diagnostics?.captionValidation;
        if (
          media === 'blocked' ||
          media === 'warning' ||
          caption?.valid === false ||
          caption?.warnings?.length
        )
          preflightIssues++;

        const scheduledAt = item.scheduledAt ?? run.scheduledAt;
        if (!scheduledAt) continue;
        const time = Date.parse(scheduledAt);
        if (!Number.isFinite(time)) continue;
        const iso = new Date(time).toISOString();
        if (!firstScheduledAt || iso < firstScheduledAt) firstScheduledAt = iso;
        if (!lastScheduledAt || iso > lastScheduledAt) lastScheduledAt = iso;
      }
    }
    return {
      draftId,
      draftTitle: group[0].draftTitle,
      runs: group,
      channelCount: channels.size,
      itemCount,
      ready,
      blocked: itemCount - ready,
      preflightIssues,
      approved,
      pending,
      firstScheduledAt,
      lastScheduledAt,
    };
  });
}
