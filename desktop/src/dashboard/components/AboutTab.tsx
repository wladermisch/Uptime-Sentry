import * as React from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import BrandMark from './BrandMark';
import { fonts, ink, paper, signal } from '../../shared-theme/themePrimitives';
import { API } from '../historyStats';
import { Pass, PassSection } from './workspace';
import { APP_VERSION, fetchLatestRelease, isNewerVersion, knownUpdate } from '../updates';

const REPO = 'https://github.com/wladermisch/Uptime-Sentry';

const mono = { fontFamily: fonts.mono, fontVariantNumeric: 'tabular-nums' } as const;

/** One labelled row of the status sheet. */
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '200px 1fr' }, gap: { xs: 0.5, sm: 2 }, px: 3, py: 1.5, borderTop: '1px solid', borderColor: 'divider', alignItems: 'center' }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Box sx={{ minWidth: 0 }}>{children}</Box>
    </Box>
  );
}

function Tag({ tone, children }: { tone: 'ok' | 'down' | 'muted'; children: React.ReactNode }) {
  return (
    <Box
      component="span"
      sx={{
        ...mono,
        display: 'inline-block',
        fontSize: 12,
        fontWeight: 700,
        letterSpacing: '0.06em',
        lineHeight: '22px',
        px: 1,
        borderRadius: '3px',
        ...(tone === 'down'
          ? { backgroundColor: signal.down, color: '#FFFFFF' }
          : { border: '1px solid', borderColor: 'divider', color: tone === 'ok' ? 'text.primary' : 'text.secondary' }),
      }}
    >
      {children}
    </Box>
  );
}

export default function AboutTab() {
  const [status, setStatus] = React.useState<{ online: boolean; running: boolean; interval: number } | null>(null);
  const [checking, setChecking] = React.useState(false);
  // A newer release an earlier (automatic) check found, so the bell's link lands on its download.
  const [update, setUpdate] = React.useState<{ message: string; url?: string } | null>(() => {
    const known = knownUpdate();
    return known ? { message: `Version ${known.tag} is available.`, url: known.url } : null;
  });

  React.useEffect(() => {
    fetch(`${API}/api/autocheck/status`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { running: boolean; intervalSeconds: number }) => { setStatus({ online: true, running: d.running, interval: d.intervalSeconds }); })
      .catch(() => { setStatus({ online: false, running: false, interval: 0 }); });
  }, []);

  const checkForUpdates = React.useCallback(async () => {
    setChecking(true);
    setUpdate(null);
    try {
      const release = await fetchLatestRelease();
      if (!release) {
        setUpdate({ message: 'No published release found on GitHub.' });
      } else if (isNewerVersion(release.tag)) {
        setUpdate({ message: `Version ${release.tag} is available.`, url: release.url });
      } else {
        setUpdate({ message: `You're on the latest version (${APP_VERSION}).` });
      }
    } catch {
      setUpdate({ message: "Couldn't reach GitHub. Check your internet connection and try again." });
    } finally {
      setChecking(false);
    }
  }, []);

  return (
    <Pass aria-label="About Uptime Sentry" maxWidth={760}>
      {/* Identity */}
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', px: 3, pt: 3, pb: 2.5 }}>
        <Box sx={(theme) => ({ color: ink, '--brandmark-ink': paper, display: 'flex', ...theme.applyStyles('dark', { color: paper, '--brandmark-ink': ink }) })}>
          <BrandMark size={56} />
        </Box>
        <Box>
          <Typography component="h2" sx={{ fontSize: 36, fontWeight: 800, fontStretch: '72%', lineHeight: 1 }}>Uptime Sentry</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
            Monitors websites and network devices from this computer and runs recovery scripts when they fail.
          </Typography>
        </Box>
      </Stack>

      {/* Status sheet */}
      <PassSection label="Status">
      <Box sx={{ mx: -3, mb: -2.5 }}>
        <Row label="Monitoring service">
          {status === null ? <CircularProgress size={14} /> : (
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <Tag tone={status.online ? 'ok' : 'down'}>{status.online ? 'ONLINE' : 'UNREACHABLE'}</Tag>
              <Typography sx={{ ...mono, fontSize: 13, color: 'text.secondary' }}>127.0.0.1:8765</Typography>
            </Stack>
          )}
        </Row>
        <Row label="Automatic checks">
          {status === null ? <CircularProgress size={14} /> : !status.online ? (
            <Typography variant="body2" color="text.secondary">Unknown while the service is unreachable</Typography>
          ) : (
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <Tag tone={status.running ? 'ok' : 'muted'}>{status.running ? 'RUNNING' : 'PAUSED'}</Tag>
              {status.running && <Typography sx={{ ...mono, fontSize: 13, color: 'text.secondary' }}>every {status.interval} s</Typography>}
            </Stack>
          )}
        </Row>
        <Row label="Version">
          <Typography sx={{ ...mono, fontSize: 13 }}>Desktop app {APP_VERSION} · Monitoring service {APP_VERSION}</Typography>
        </Row>
        <Row label="Updates">
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
            <Button
              size="small"
              variant="outlined"
              onClick={() => { void checkForUpdates(); }}
              disabled={checking}
              startIcon={checking ? <CircularProgress size={14} color="inherit" /> : undefined}
            >
              {checking ? 'Checking…' : 'Check for updates'}
            </Button>
            {update?.url && (
              <Button size="small" variant="contained" startIcon={<OpenInNewIcon />} onClick={() => { window.open(update.url, '_blank', 'noopener'); }}>
                Download update
              </Button>
            )}
            {update && <Typography variant="body2" color="text.secondary" role="status">{update.message}</Typography>}
          </Stack>
        </Row>
      </Box>
      </PassSection>

      {/* Credits */}
      <PassSection label="Credits">
        <Typography variant="body2">
          Free and open source, made by <strong>Wlad Ermisch</strong>.
        </Typography>
        <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap', rowGap: 1 }}>
          <Button size="small" variant="outlined" startIcon={<OpenInNewIcon />} onClick={() => { window.open(REPO, '_blank', 'noopener'); }}>
            Source on GitHub
          </Button>
          <Button size="small" variant="outlined" startIcon={<OpenInNewIcon />} onClick={() => { window.open('https://ko-fi.com/wladermisch', '_blank', 'noopener'); }}>
            Support on Ko-fi
          </Button>
        </Stack>
      </PassSection>
    </Pass>
  );
}
