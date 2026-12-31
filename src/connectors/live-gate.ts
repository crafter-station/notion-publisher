/** Only an authenticated request with an explicit action can authorize a write. */
export function publishRequested(url?: string): boolean {
  const params = new URL(url || '/', 'http://localhost').searchParams;
  return params.getAll('live').join(',') === 'true' && !params.has('action');
}

/** Historical Notion rows (including previews) are never implicit confirmations. */
export function contentOsPublishDecision(input: {
  confirmed?: boolean;
  cuentaEstado?: string;
  publicacionModo?: string | null;
  canalEstadoDelConector?: string;
}) {
  if (input.confirmed !== true) return { dryRun: true, reason: 'confirmation_required' };
  if (input.cuentaEstado !== 'Activa') return { dryRun: true, reason: 'inactive_account' };
  if (input.publicacionModo !== 'live') return { dryRun: true, reason: 'publication_not_confirmed' };
  if (input.canalEstadoDelConector !== 'live') return { dryRun: true, reason: 'inactive_channel' };
  return { dryRun: false, reason: 'confirmed' };
}
