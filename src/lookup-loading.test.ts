import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { loadIndependentLookups } from './lookup-loading';

test('a failed lookup does not discard successful filter options', async () => {
  const applied: Record<string, any[]> = {};
  const results = await loadIndependentLookups(['/campuses', '/floors', '/buildings'], async path => {
    if (path === '/floors') throw new Error('temporary failure');
    return [{ id: path }];
  }, (path, value) => { applied[path] = value; });
  assert.deepEqual(applied['/campuses'], [{ id: '/campuses' }]);
  assert.deepEqual(applied['/buildings'], [{ id: '/buildings' }]);
  assert.equal(applied['/floors'], undefined);
  assert.deepEqual(results.filter(item => item.error).map(item => item.path), ['/floors']);
});

test('a malformed lookup is reported and does not replace existing options', async () => {
  const applied: string[] = [];
  const results = await loadIndependentLookups(['/rooms'], async () => ({ error: 'unavailable' }), path => applied.push(path));
  assert.deepEqual(applied, []);
  assert.equal(results[0].error, true);
});

test('transient failures are retried once and client errors are not retried', async () => {
  let transientCalls = 0;
  const transient = await loadIndependentLookups(['/campuses'], async () => {
    if (++transientCalls === 1) throw new Error('network failure');
    return [{ id: 1 }];
  }, () => {});
  assert.equal(transientCalls, 2);
  assert.equal(transient[0].error, false);
  let deniedCalls = 0;
  await loadIndependentLookups(['/campuses'], async () => {
    deniedCalls++;
    throw Object.assign(new Error('denied'), { status: 403 });
  }, () => {});
  assert.equal(deniedCalls, 1);
});

test('fast options are applied without waiting for an unrelated slow lookup', async () => {
  let releaseSlow!: () => void;
  const slow = new Promise<void>(resolve => { releaseSlow = resolve; });
  const applied: string[] = [];
  const pending = loadIndependentLookups(['/slow', '/fast'], async path => {
    if (path === '/slow') await slow;
    return [path];
  }, path => applied.push(path));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(applied, ['/fast']);
  releaseSlow();
  await pending;
  assert.deepEqual(applied, ['/fast', '/slow']);
});
