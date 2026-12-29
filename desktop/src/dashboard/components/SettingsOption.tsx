import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Typography from '@mui/material/Typography';

/** A checkbox option with an optional one-line explanation under it. */
export default function SettingsOption({ checked, onChange, label, help }: { checked: boolean; onChange: (v: boolean) => void; label: string; help?: string }) {
  return (
    <Box>
      <FormControlLabel
        control={<Checkbox checked={checked} onChange={(e) => { onChange(e.target.checked); }} />}
        label={label}
        sx={{ ml: -1, '& .MuiFormControlLabel-label': { fontSize: 14 } }}
      />
      {help && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', ml: 4.5, mt: -0.75, lineHeight: 1.45 }}>
          {help}
        </Typography>
      )}
    </Box>
  );
}
