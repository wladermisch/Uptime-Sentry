import { afterEach, describe, expect, it, vi } from 'vitest';
import { recoveryCommands, type Backup } from '../src/dashboard/backup';
import { makeMasker } from '../src/dashboard/logMask';
import { dropDuplicateTargets, migrateTargetIds } from '../src/dashboard/targetIds';
import { isNewerVersion, parseRelease, safeReleaseUrl } from '../src/dashboard/updates';
import { installMemoryStorage } from './helpers';

afterEach(() => { vi.unstubAllGlobals(); });

describe('target migration', () => {
  it('renumbers ids the service cannot store and keeps the rest', () => {
    installMemoryStorage();
    const { targets, changed } = migrateTargetIds([{ id: 4 }, { id: 1_700_000_000_000 }]);
    expect(changed).toBe(true);
    expect(targets.map((t) => t.id)).toEqual([4, 5]);
  });

  it('drops a second copy of the same check in one profile', () => {
    const { targets } = dropDuplicateTargets([
      { id: 1, profileId: 'a', type: 'PING', host: '8.8.8.8' },
      { id: 2, profileId: 'a', type: 'PING', host: ' 8.8.8.8 ' },
      { id: 3, profileId: 'b', type: 'PING', host: '8.8.8.8' },
    ]);
    expect(targets.map((t) => t.id)).toEqual([1, 3]);
  });
});

describe('updates', () => {
  it('compares versions part by part', () => {
    expect(isNewerVersion('v0.10.0', 'v0.9.2')).toBe(true);
    expect(isNewerVersion('v0.7.1', 'v0.7.1')).toBe(false);
    expect(isNewerVersion('v0.7.0', 'v0.7.1')).toBe(false);
  });

  it('only opens GitHub addresses', () => {
    const releases = 'https://github.com/wladermisch/Uptime-Sentry/releases';
    expect(safeReleaseUrl('https://example.com/setup.exe')).toBe(releases);
    expect(safeReleaseUrl('javascript:alert(1)')).toBe(releases);
    expect(parseRelease({ tag_name: 'v1.0.0', html_url: 'https://github.com/a/b', assets: [] })?.url).toBe('https://github.com/a/b');
    expect(parseRelease({ message: 'Not Found' })).toBeNull();
  });
});

describe('sharing a log', () => {
  it('masks names and addresses but keeps the local service address', () => {
    const mask = makeMasker({ names: ['Home NAS'], hosts: ['http://nas.local:5000'] }, { names: true, addresses: true });
    const line = mask('Target Home NAS is slow: nas.local 192.168.1.20 via 127.0.0.1');
    expect(line).not.toContain('Home NAS');
    expect(line).not.toContain('nas.local');
    expect(line).not.toContain('192.168.1.20');
    expect(line).toContain('127.0.0.1');
  });
});

describe('restoring a backup', () => {
  it('lists the commands the targets would run', () => {
    const backup = { local: { uptime_sentry_targets: JSON.stringify([{ name: 'A', recoveryAction: ' restart.bat ' }, { name: 'B', recoveryAction: '' }]) } } as unknown as Backup;
    expect(recoveryCommands(backup)).toEqual([{ name: 'A', command: 'restart.bat' }]);
  });
});
