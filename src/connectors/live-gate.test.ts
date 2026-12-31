import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentOsPublishDecision, publishRequested } from './live-gate';

test('only a single explicit publish action authorizes a webhook write', () => {
  for (const url of ['/', '/?live=1', '/?live=false', '/?live=true&live=false', '/?action=preview&live=true']) {
    assert.equal(publishRequested(url), false);
  }
  assert.equal(publishRequested('/?live=true'), true);
});

test('confirmation applies only to live rows, active accounts and connected channels', () => {
  const ready = { confirmed: true, cuentaEstado: 'Activa', publicacionModo: 'live', canalEstadoDelConector: 'live' };
  assert.equal(contentOsPublishDecision(ready).dryRun, false);
  for (const partial of [{ confirmed: false }, { cuentaEstado: 'Pausada' }, { publicacionModo: '' },
    { publicacionModo: 'dry-run' }, { canalEstadoDelConector: 'draft' }]) {
    assert.equal(contentOsPublishDecision({ ...ready, ...partial }).dryRun, true);
  }
});

test('the root test preload blocks unexpected provider requests', async () => {
  await assert.rejects(fetch('https://unexpected.invalid'), /Unexpected fetch/);
});
