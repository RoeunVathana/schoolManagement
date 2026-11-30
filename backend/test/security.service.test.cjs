require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { SecurityService } = require('../src/security/security.service');

function createSecurityService(cacheStore = new Map()) {
  const config = { get: (_key, fallback) => fallback };
  const cache = {
    async get(key) { return cacheStore.get(key) || null; },
    async set(key, value) { cacheStore.set(key, value); return true; },
    async delete(key) { cacheStore.delete(key); return true; },
  };
  const telegram = { async sendSecurityAlert() { return true; } };
  return new SecurityService(config, telegram, cache);
}

test('progressive login delay starts after five failures and resets after success', async () => {
  const cache = new Map();
  const firstInstance = createSecurityService(cache);
  const secondInstance = createSecurityService(cache);
  const request = { ip: '203.0.113.20', socket: { remoteAddress: '203.0.113.20' } };

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    assert.equal(await firstInstance.loginCooldownSeconds(request), 0);
    await firstInstance.recordLoginFailure(request);
  }
  assert.equal(await firstInstance.loginCooldownSeconds(request), 0);
  await firstInstance.recordLoginFailure(request);
  assert.equal(await firstInstance.loginCooldownSeconds(request), 10);
  assert.equal(await secondInstance.loginCooldownSeconds(request), 10);

  // The controller only records another failure after the cooldown expires;
  // calling it directly here verifies the next progressive step.
  await firstInstance.recordLoginFailure(request);
  assert.equal(await firstInstance.loginCooldownSeconds(request), 20);

  await firstInstance.clearLoginFailures(request);
  assert.equal(await firstInstance.loginCooldownSeconds(request), 0);
  assert.equal(await secondInstance.loginCooldownSeconds(request), 0);
});
