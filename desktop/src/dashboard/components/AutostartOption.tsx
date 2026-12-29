import * as React from 'react';
import Alert from '@mui/material/Alert';
import { isTauri } from '@tauri-apps/api/core';
import { disable, enable, isEnabled } from '@tauri-apps/plugin-autostart';
import SettingsOption from './SettingsOption';

/**
 * "Start with Windows". The operating system holds this state, so it applies at once instead of with
 * Save, and it is only offered in the desktop window.
 */
export default function AutostartOption() {
  const [on, setOn] = React.useState<boolean | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!isTauri()) return;
    isEnabled().then(setOn).catch((e: unknown) => { setError(String(e)); });
  }, []);

  if (!isTauri()) return null;

  const change = (v: boolean) => {
    setError(null);
    (v ? enable() : disable())
      .then(isEnabled)
      .then(setOn)
      .catch((e: unknown) => { setError(String(e)); });
  };

  return (
    <>
      <SettingsOption
        checked={on === true}
        onChange={change}
        label="Start with Windows"
        help="Starts in the tray when you sign in, so checks run without opening the window. Applies right away."
      />
      {error && <Alert severity="error">Couldn’t read or change the start-up entry: {error}</Alert>}
    </>
  );
}
