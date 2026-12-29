import { afterEach, describe, expect, it, vi } from 'vitest';
import { syncTargetsToBackend } from '../src/dashboard/backendSync';
import { nextTargetId } from '../src/dashboard/targetIds';
import { installMemoryStorage } from './helpers';

afterEach(() => { vi.unstubAllGlobals(); });

async function sync(stored: Record<string, unknown>) {
  installMemoryStorage(stored);
  const calls: { url: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
    calls.push({ url, body: JSON.parse(init.body) as unknown });
    return { ok: true };
  });
  await syncTargetsToBackend();
  return calls;
}

const target = (id: number, profileId: string) => ({ id, profileId, name: `T${id}`, type: 'HTTP', host: 'https://example.com', timeout: 5 });

describe('sync to the monitoring service', () => {
  it('sends the check interval of the active profile', async () => {
    const calls = await sync({
      uptime_sentry_active_id: 'a',
      uptime_sentry_profiles: [{ id: 'a', name: 'A', checkInterval: 15 }, { id: 'b', name: 'B', checkInterval: 5 }],
      uptime_sentry_targets: [target(1, 'a'), target(2, 'b')],
    });
    expect(calls.find((c) => c.url.endsWith('/api/autocheck/interval'))?.body).toEqual({ intervalSeconds: 15 });
    expect((calls[0].body as { id: number }[]).map((t) => t.id)).toEqual([1]);
  });

  it('uses the shortest interval when background profiles run too', async () => {
    const calls = await sync({
      uptime_sentry_active_id: 'a',
      uptime_sentry_profiles: [{ id: 'a', name: 'A', checkInterval: 60 }, { id: 'b', name: 'B', checkInterval: 20, backgroundRunning: true }],
      uptime_sentry_targets: [],
    });
    expect(calls.find((c) => c.url.endsWith('/api/autocheck/interval'))?.body).toEqual({ intervalSeconds: 20 });
  });
});

describe('target ids', () => {
  it('does not hand out the id of a removed target again', () => {
    installMemoryStorage();
    expect(nextTargetId([{ id: 1 }, { id: 2 }])).toBe(3);
    // Target 3 was added and removed: its recorded checks must not show up under a new target.
    expect(nextTargetId([{ id: 1 }])).toBe(4);
  });
});
