import assert from 'node:assert/strict';
import {
  buildGoToCallRanking,
  filterCallsByDailyTimeWindow,
  isDateWithinDailyTimeWindow,
  parseTimeToMinutes,
} from './analytics';

const call = (
  name: string,
  when: string,
  duration: number,
  answered: boolean,
  direction: 'inbound' | 'outbound' | 'internal'
) => ({ name, when: new Date(when), duration, answered, direction });

const calls = [
  call('Ana', '2026-05-12T08:30:00', 120, true, 'outbound'),
  call('Ana', '2026-05-12T09:45:00', 60, false, 'inbound'),
  call('Bruno', '2026-05-12T10:10:00', 300, true, 'internal'),
  call('Ana', '2026-05-12T23:30:00', 180, true, 'outbound'),
  call('Bruno', '2026-05-13T01:30:00', 90, false, 'inbound'),
];

assert.equal(parseTimeToMinutes('08:30'), 510);
assert.equal(parseTimeToMinutes('24:00'), null);
assert.equal(isDateWithinDailyTimeWindow(new Date('2026-05-12T09:00:00'), '08:00', '12:00'), true);
assert.equal(isDateWithinDailyTimeWindow(new Date('2026-05-12T13:00:00'), '08:00', '12:00'), false);
assert.equal(isDateWithinDailyTimeWindow(new Date('2026-05-12T23:30:00'), '22:00', '02:00'), true);
assert.equal(isDateWithinDailyTimeWindow(new Date('2026-05-13T01:30:00'), '22:00', '02:00'), true);
assert.equal(isDateWithinDailyTimeWindow(new Date('2026-05-12T15:00:00'), '22:00', '02:00'), false);

const morning = filterCallsByDailyTimeWindow(calls, (row) => row.when, '08:00', '12:00');
assert.deepEqual(morning.map((row) => row.name), ['Ana', 'Ana', 'Bruno']);

const overnight = filterCallsByDailyTimeWindow(calls, (row) => row.when, '22:00', '02:00');
assert.deepEqual(overnight.map((row) => row.duration), [180, 90]);

const ranking = buildGoToCallRanking(calls, {
  getName: (row) => row.name,
  getDuration: (row) => row.duration,
  getAnswered: (row) => row.answered,
  getDirection: (row) => row.direction,
});

assert.equal(ranking[0].name, 'Ana');
assert.equal(ranking[0].calls, 3);
assert.equal(ranking[0].answered, 2);
assert.equal(ranking[0].totalDuration, 360);
assert.equal(ranking[0].avgDuration, 120);
assert.equal(ranking[0].attendanceRate, 67);
assert.deepEqual(ranking[0].directionCounts, { inbound: 1, outbound: 2, internal: 0 });

assert.equal(ranking[1].name, 'Bruno');
assert.equal(ranking[1].calls, 2);
assert.equal(ranking[1].avgDuration, 195);
assert.deepEqual(ranking[1].directionCounts, { inbound: 1, outbound: 0, internal: 1 });

console.log('goto analytics tests passed');
