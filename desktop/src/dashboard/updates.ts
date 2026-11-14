/**
 * Update checks against the project's GitHub releases. The automatic check is opt-in: it only runs
 * when "Check for updates automatically" is on (asked in the setup assistant, changeable in Settings).
 * It sends one anonymous request to the public GitHub API; nothing about this computer is included.
 */
import { SETTINGS_SAVED } from './components/AppGate';

/** Kept in step with package.json by release.py. */
export const APP_VERSION = 'v0.7.1';

const REPO = 'https://github.com/wladermisch/Uptime-Sentry';
const RELEASES_URL = `${REPO}/releases`;
const LATEST_API = 'https://api.github.com/repos/wladermisch/Uptime-Sentry/releases/latest';

export const LATEST_RELEASE_KEY = 'uptime_sentry_latest_release';
export const LATEST_RELEASE_URL_KEY = 'uptime_sentry_latest_release_url';
export const UPDATE_CHECKED_KEY = 'uptime_sentry_update_checked_at';
/** Fired when a check stored a newer release, so the bell can show it at once. */
export const UPDATE_FOUND = 'update-found';
/** Fired when the automatic-check choice changed outside Settings (the setup assistant). */
export const UPDATE_PREFS_CHANGED = 'update-prefs-changed';

/** How often the automatic check asks GitHub. */
const CHECK_EVERY_MS = 12 * 60 * 60 * 1000;
/** How often the watcher looks whether a check is due (cheap, no request). */
const WAKE_EVERY_MS = 30 * 60 * 1000;

export interface ReleaseInfo {
  tag: string;
  url: string;
}

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
}

function stripV(version: string): string {
  return version.trim().replace(/^v/i, '');
}

/** True when `latest` is a higher version than `current` ("v0.10.0" > "v0.9.2"); numeric collation compares each part as a number. */
export function isNewerVersion(latest: string, current: string = APP_VERSION): boolean {
  return stripV(latest).localeCompare(stripV(current), undefined, { numeric: true }) > 0;
}

/** Only ever open download links that point at GitHub; anything else falls back to the releases page. */
export function safeReleaseUrl(candidate: unknown): string {
  if (typeof candidate !== 'string') return RELEASES_URL;
  try {
    const url = new URL(candidate);
    const trusted = url.protocol === 'https:' && (url.hostname === 'github.com' || url.hostname.endsWith('.githubusercontent.com'));
    return trusted ? url.href : RELEASES_URL;
  } catch {
    return RELEASES_URL;
  }
}

/** Reads the fields we need from GitHub's release JSON, checking their types instead of trusting the payload. */
export function parseRelease(json: unknown): ReleaseInfo | null {
  if (typeof json !== 'object' || json === null) return null;
  const fields = new Map<string, unknown>(Object.entries(json));
  const tag = fields.get('tag_name');
  const page = fields.get('html_url');
  const assets = fields.get('assets');
  if (typeof tag !== 'string') return null;
  const exe = Array.isArray(assets)
    ? (assets as { name?: unknown; browser_download_url?: unknown }[]).find((a) => typeof a.name === 'string' && a.name.endsWith('.exe'))
    : undefined;
  return { tag, url: safeReleaseUrl(exe?.browser_download_url ?? page) };
}

/** Asks GitHub for the latest release. Throws when GitHub can't be reached; null when there is no release. */
export async function fetchLatestRelease(): Promise<ReleaseInfo | null> {
  const res = await fetch(LATEST_API, { headers: { Accept: 'application/vnd.github+json' } });
  const release = res.ok ? parseRelease(await res.json()) : null;
  write(UPDATE_CHECKED_KEY, new Date().toISOString());
  if (release && isNewerVersion(release.tag)) {
    write(LATEST_RELEASE_KEY, release.tag);
    write(LATEST_RELEASE_URL_KEY, release.url);
    window.dispatchEvent(new CustomEvent(UPDATE_FOUND));
  }
  return release;
}

/** A newer release found by an earlier check, if it is still newer than this version. */
export function knownUpdate(): ReleaseInfo | null {
  const tag = read(LATEST_RELEASE_KEY);
  if (!tag || !isNewerVersion(tag)) return null;
  return { tag, url: safeReleaseUrl(read(LATEST_RELEASE_URL_KEY)) };
}

export function autoCheckEnabled(): boolean {
  try {
    const s = JSON.parse(read('uptime_sentry_settings') || '{}') as { autoCheckUpdates?: unknown };
    return s.autoCheckUpdates === true;
  } catch {
    return false;
  }
}

function checkDue(): boolean {
  const last = Date.parse(read(UPDATE_CHECKED_KEY) ?? '');
  return Number.isNaN(last) || Date.now() - last >= CHECK_EVERY_MS;
}

/**
 * Checks at start-up and then every 12 hours, but only while the person has turned automatic checks on.
 * Returns a function that stops the watcher.
 */
export function startUpdateWatcher(): () => void {
  let running = false;
  const tick = () => {
    if (running || !autoCheckEnabled() || !checkDue()) return;
    running = true;
    fetchLatestRelease()
      .catch(() => { /* offline: try again on a later tick */ })
      .finally(() => { running = false; });
  };
  tick();
  const timer = setInterval(tick, WAKE_EVERY_MS);
  // Turning the option on in Settings checks right away instead of waiting for the next tick.
  window.addEventListener(SETTINGS_SAVED, tick);
  window.addEventListener(UPDATE_PREFS_CHANGED, tick);
  return () => {
    clearInterval(timer);
    window.removeEventListener(SETTINGS_SAVED, tick);
    window.removeEventListener(UPDATE_PREFS_CHANGED, tick);
  };
}
