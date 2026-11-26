'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/lib/pricing');

test('rules match the product spec', () => {
  assert.equal(P.RULES.cashRefundsPerMonth, 2);
  assert.equal(P.RULES.freeWaitMin, 5);
  assert.deepEqual(Object.keys(P.RULES.planWeeks).sort(), ['month', 'week']);
});

test('distance is road-adjusted haversine', () => {
  const km = P.kmBetween({ lat: 12.911, lng: 77.647 }, { lat: 12.924, lng: 77.684 });
  assert.ok(km > 4 && km < 8, String(km));
});

test('month plan is cheaper per ride than week plan; totals round to ₹10', () => {
  const slots = [1, 2, 3, 4, 5].flatMap(d => [{ weekday: d, direction: 'am', timeMin: 570 }, { weekday: d, direction: 'pm', timeMin: 1110 }]);
  const q = P.quote({ mode: 'cab', km: 6, slots });
  const w = P.planTotal({ perRide: q.perRide, perWeek: q.perWeek, pattern: 'daily', planLength: 'week' });
  const m = P.planTotal({ perRide: q.perRide, perWeek: q.perWeek, pattern: 'daily', planLength: 'month' });
  assert.ok(m.total / m.rides < w.total / w.rides);
  assert.equal(m.total % 10, 0); assert.equal(w.total % 10, 0);
});
