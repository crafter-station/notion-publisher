import { readPostizIntegrations } from './postiz-adapter';
import { env } from 'cloudflare:workers';
import type { ConnectionInventory } from './connections';
import { postizCoverage } from '../postiz-coverage';

export async function postizConnections(): Promise<ConnectionInventory> {
  const result: ConnectionInventory = {
    provider: 'postiz',
    coverage: postizCoverage(null),
    state: 'missing_configuration',
    checkedAt: new Date().toISOString(),
    message:
      'Conecta el servidor Postiz y su clave de API. Instalarlo en tu equipo no lo conecta automáticamente a esta web.',
    accounts: [],
    groups: [],
  };
  const discovery = await readPostizIntegrations(
    env as unknown as Record<string, unknown>,
  );
  if (!discovery.configured) return result;
  if (discovery.failed)
    return {
      ...result,
      state: 'read_failed',
      message:
        discovery.failed === 401
          ? 'Postiz rechazó la clave de API.'
          : 'No se pudo verificar Postiz.',
    };
  const accounts = discovery.accounts;
  return {
    ...result,
    state: 'read_verified',
    coverage: postizCoverage(
      accounts.map((a) => ({ channel: a.identifier, connected: !a.disabled })),
    ),
    message: accounts.length
      ? 'Cuentas consultadas en Postiz. Los formatos y permisos para publicar se validan por canal.'
      : 'Servidor Postiz verificado. Todavía no tiene cuentas conectadas; añádelas en Postiz.',
    accounts: accounts.map((a) => ({
      id: a.id,
      name: a.name,
      channel: a.identifier,
      connected: !a.disabled,
      hidden: false,
    })),
  };
}
