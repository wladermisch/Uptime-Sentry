import { vi } from 'vitest';
import type { CheckResult } from '../src/dashboard/home/boardModel';

/** localStorage for tests that run outside a browser. */
export function installMemoryStorage(initial: Record<string, unknown> = {}) {
  const data = new Map<string, string>(
    Object.entries(initial).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]),
  );
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v); },
    removeItem: (k: string) => { data.delete(k); },
  });
  return data;
}

/** A check `minute` minutes into 1 March 2026. */
export function check(minute: number, success: boolean, extra: Partial<CheckResult> = {}): CheckResult {
  const p = (n: number) => String(n).padStart(2, '0');
  return {
    targetId: 1,
    targetName: 'Web',
    timestamp: `2026-03-01 ${p(Math.floor(minute / 60))}:${p(minute % 60)}:00`,
    success,
    durationMillis: success ? 100 : -1,
    message: success ? 'HTTP 200' : 'HTTP 503',
    ...extra,
  };
}
