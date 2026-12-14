import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPowerCurve, simplifyCurve, slimWorkoutSummary } from './workout-summary.mjs';

test('short alternating intervals keep every vertical edge, regardless of point count', () => {
  const steps = Array.from({ length: 100 }, (_, i) => ({ Time: 15, Power: i % 2 ? 0.5 : 1.5 }));
  const powerCurve = buildPowerCurve(steps);
  assert.equal(powerCurve.length, 200);
  assert.deepEqual(slimWorkoutSummary({ powerCurve }).powerCurve, powerCurve);
});

test('only duplicate and collinear points disappear, including across step boundaries', () => {
  const curve = [[0, 40], [5, 50], [5, 50], [10, 60], [15, 60], [20, 60],
    [20, 80], [25, 70.001], [30, 60]];
  assert.deepEqual(simplifyCurve(curve), [
    [0, 40], [10, 60], [20, 60], [20, 80], [25, 70.001], [30, 60]
  ]);
});

test('fractional times, descending ramps and peaks above 250% FTP are preserved', () => {
  const curve = buildPowerCurve([{ Time: 2.5, Power: 3 }, { Time: 10, StartPower: 0.625, EndPower: 0.5 }]);
  assert.deepEqual(simplifyCurve(curve), [[0, 300], [2.5, 300], [2.5, 62.5], [12.5, 50]]);
});
