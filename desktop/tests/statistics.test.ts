import { describe, expect, it } from 'vitest';
import { checksFor, computeIncidents, formatPct, formatSpan, windowStats } from '../src/dashboard/historyStats';
import { percentile } from '../src/dashboard/reportModel';
import { alertEvents, deriveRow, parseTs, type Target } from '../src/dashboard/home/boardModel';
import { check } from './helpers';

const target = { id: 1, name: 'Web', type: 'HTTP', host: 'https://example.com' } as Target;
const at = (minute: number) => parseTs(check(minute, true).timestamp);

describe('outages and availability', () => {
  const history = [check(0, true), check(1, false), check(2, false), check(3, true), check(4, false, { maintenance: true })];
  const checks = checksFor(history, 1);

  it('leaves maintenance checks out', () => {
    expect(checks).toHaveLength(4);
  });

  it('measures an outage from the first failed check to the next good one', () => {
    const [incident] = computeIncidents(checks, at(10));
    expect(incident.durationMs).toBe(120_000);
    expect(incident.failedChecks).toHaveLength(2);
    const stats = windowStats(checks, [incident], at(0), at(10), at(10));
    expect(stats.availability).toBe(50);
    expect(stats.downtimeMs).toBe(120_000);
  });

  it('never rounds a failed check up to 100%', () => {
    expect(formatPct(100)).toBe('100%');
    expect(formatPct(((43_200 - 1) / 43_200) * 100)).toBe('99.99%');
    expect(formatPct(99.99)).toBe('99.99%');
    expect(formatPct(50)).toBe('50.00%');
    expect(formatPct(null)).toBe('no data');
  });

  it('formats spans and percentiles', () => {
    expect(formatSpan(0)).toBe('none');
    expect(formatSpan(7_500_000)).toBe('2 h 05 min');
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95)).toBe(10);
    expect(percentile([], 95)).toBeNull();
  });
});

describe('board', () => {
  it('counts uptime the way reports do, without maintenance checks', () => {
    const row = deriveRow(target, [check(0, true), check(1, false, { maintenance: true }), check(2, true)], {});
    expect(row.uptime).toBe(100);
  });

  it('reports each change of state once', () => {
    const events = alertEvents([check(0, true), check(1, false), check(2, false), check(3, true)]);
    expect(events.map((e) => e.kind)).toEqual(['up', 'down']);
  });
});
