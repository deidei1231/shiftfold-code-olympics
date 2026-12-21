import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTimeline, formatDuration, parseInstant, SAMPLE, makeProjector} from './timeline.mjs';
const json = JSON.stringify;
const ev = (id, at, label = id) => ({id, at, label});
test('Sydney fallback reverses apparent order while actual time advances', () => {
  const {rows, errors} = buildTimeline(json(SAMPLE), 'Australia/Sydney');
  assert.deepEqual(errors, []);
  assert.deepEqual(rows.map(x => [x.id, x.local, x.offset]), [
    ['sent','2027-04-04 02:50:00','+11:00'], ['seen','2027-04-04 02:05:00','+10:00']]);
  assert.deepEqual([rows[1].elapsedMs, rows[1].wallDeltaMs, rows[1].offsetDeltaMs, rows[1].relation],
    [900_000, -2_700_000, -3_600_000, 'reversed']);
});
test('explicit offsets distinguish both copies of a repeated clock time', () => {
  const result = buildTimeline(json([ev('a','2027-04-04T02:15+10:00'),ev('b','2027-04-04T02:15+11:00')]),'Australia/Sydney');
  assert.deepEqual(result.rows.map(r => r.id), ['b','a']);
  assert.deepEqual([result.rows[1].elapsedMs,result.rows[1].wallDeltaMs,result.rows[1].relation], [3_600_000,0,'fold']);
});
test('Sydney spring gap expands perceived time, not elapsed time', () => {
  const result = buildTimeline(json([ev('a','2027-10-02T15:55Z'),ev('b','2027-10-02T16:05Z')]),'Australia/Sydney');
  assert.deepEqual([result.rows[1].elapsedMs,result.rows[1].wallDeltaMs,result.rows[1].relation], [600_000,4_200_000,'gap']);
});
test('ties preserve source ordering for equivalent instants and do not imply a clock change', () => {
  const result = buildTimeline(json([ev('b','2027-01-01T00:00:00.1Z'),ev('a','2027-01-01T05:45:00.100+05:45')]),'Asia/Kathmandu');
  assert.deepEqual(result.rows.map(x => x.id),['b','a']);
  assert.deepEqual([result.rows[1].elapsedMs,result.rows[1].offset,result.rows[1].relation],[0,'+05:45','steady']);
});
test('validated instant handles leap day, milliseconds, and day rollover', () => {
  assert.equal(new Date(parseInstant('2028-02-29T00:00:00.09+14:00')).toISOString(),'2028-02-28T10:00:00.090Z');
  assert.equal(new Date(parseInstant('2027-12-31T23:59-03:30')).toISOString(),'2028-01-01T03:29:00.000Z');
  assert.equal(makeProjector('America/St_Johns')(parseInstant('2027-01-01T04:00Z')).offset,'−03:30');
});
for (const bad of [null, '2027-04-04T02:15', '2027-02-29T00:00Z', '2027-04-31T00:00Z',
  '2027-00-10T00:00Z','2027-01-00T00:00Z','2027-01-01T24:00Z','2027-01-01T00:60Z',
  '2027-01-01T00:00:60Z','2027-01-01T00:00+14:01','2027-01-01T00:00-00:00',
  '2027-01-01T00:00Z\n','2027-01-01T00:00:00.1234Z','1899-12-31T23:59Z']) {
  test('rejects invalid instant ' + json(bad), () => assert.throws(() => parseInstant(bad),RangeError));
}
test('malformed JSON and zone are controlled validation errors', () => {
  for(const [input, zone] of [['{','UTC'],['null','UTC'],['[]','UTC'],['[{}]','No/Place'],
    ['[{}]','+05:00'], [' '.repeat(140001),'UTC'],[json(Array(251).fill({})),'UTC']]) {
    const r=buildTimeline(input,zone); assert.equal(r.rows.length,0); assert.ok(r.errors.length);
  }
});
test('rejects duplicates and bad field shapes without leaking partial rows', () => {
  const r=buildTimeline(json([ev('__proto__','2027-01-01T00:00Z'),ev('__proto__','bad',''),{}]),'UTC');
  assert.equal(r.rows.length,0); assert.equal(r.errors.length,6);
  assert.match(r.errors[0],/duplicate id/);
});
test('duration uses exact millisecond arithmetic and signs', () => {
  assert.equal(formatDuration(-2_700_000),'−45m');
  assert.equal(formatDuration(93_784_005),'+1d 2h 3m 4s 5ms');
  assert.equal(formatDuration(0),'0s'); assert.equal(formatDuration(null),'—');
});
