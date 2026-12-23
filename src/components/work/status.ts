import type { DayStatus } from '@/lib/calendar';

/** Label and colours for each day status (calendar cells, chips, legends). */
export const STATUS: Record<DayStatus, { label: string; chip: string; dot: string; cell: string }> = {
   present: { label: 'Present', chip: 'bg-success/12 text-success', dot: 'bg-success', cell: 'bg-success/8' },
   late: {
      label: 'Late',
      chip: 'bg-highlight/18 text-warning',
      dot: 'bg-highlight',
      cell: 'bg-highlight/12',
   },
   absent: {
      label: 'Absent',
      chip: 'bg-destructive/12 text-destructive',
      dot: 'bg-destructive',
      cell: 'bg-destructive/8',
   },
   leave: {
      label: 'On leave',
      chip: 'bg-accent text-accent-foreground',
      dot: 'bg-primary',
      cell: 'bg-accent/70',
   },
   holiday: {
      label: 'Holiday',
      chip: 'bg-brand-accent/12 text-brand-accent',
      dot: 'bg-brand-accent',
      cell: 'bg-brand-accent/8',
   },
   weekend: {
      label: 'Weekend',
      chip: 'bg-muted text-muted-foreground',
      dot: 'bg-muted-foreground/40',
      cell: 'bg-muted/60',
   },
   upcoming: { label: 'Upcoming', chip: 'bg-muted text-muted-foreground', dot: 'bg-border', cell: '' },
   today: {
      label: 'Not in yet',
      chip: 'bg-muted text-muted-foreground',
      dot: 'bg-muted-foreground',
      cell: '',
   },
};

/** "09:12" in the company's time zone. */
export const timeIn = (at: Date | string | null, timezone: string) =>
   at
      ? new Date(at).toLocaleTimeString('en-GB', {
           timeZone: timezone,
           hour: '2-digit',
           minute: '2-digit',
           hourCycle: 'h23',
        })
      : '—';

export const hoursText = (h: number) => {
   const whole = Math.floor(h);
   const min = Math.round((h - whole) * 60);
   return h <= 0 ? '—' : `${whole}h ${String(min).padStart(2, '0')}m`;
};
