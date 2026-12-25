import test from 'node:test';
import assert from 'node:assert/strict';
import { getIsTouchDevice, swipeStep } from '../app/lib/utils.ts';
import { vmFromHash, vms } from '../app/lib/vms.ts';

test('the URL hash picks the matching VM window', () => {
  assert.equal(vmFromHash('#projects'), 'projects');
  assert.equal(vmFromHash('#Contact'), 'contact');
  assert.equal(vmFromHash('about'), 'about');
  assert.equal(vmFromHash(''), null);
  assert.equal(vmFromHash('#main-content'), null);
  assert.deepEqual(vms.map(vm => vm.vmid), [100, 101, 102, 103]);
});

test('touch detection is safe during server rendering', () => {
  assert.equal(getIsTouchDevice(), true);
});

test('a swipe changes the project only when it is long and mostly horizontal', () => {
  assert.equal(swipeStep(-80, 10), 1);
  assert.equal(swipeStep(80, -10), -1);
  assert.equal(swipeStep(-49, 0), 0);
  assert.equal(swipeStep(-80, 120), 0);
  assert.equal(swipeStep(0, 0), 0);
});
