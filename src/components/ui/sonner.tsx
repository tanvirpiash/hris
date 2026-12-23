'use client';

import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { useTheme } from '@/components/theme/theme-provider';

/** Sonner toaster themed with the app's design tokens (follows light/dark mode). */
function Toaster({ ...props }: ToasterProps) {
   const { resolvedTheme } = useTheme();
   return (
      <Sonner
         theme={resolvedTheme}
         className='toaster group'
         style={
            {
               '--normal-bg': 'var(--popover)',
               '--normal-text': 'var(--popover-foreground)',
               '--normal-border': 'var(--border)',
               '--border-radius': 'var(--radius)',
            } as React.CSSProperties
         }
         toastOptions={{
            classNames: {
               toast: 'font-sans shadow-lg',
               description: 'text-muted-foreground',
               actionButton: 'bg-primary text-primary-foreground',
               cancelButton: 'bg-muted text-muted-foreground',
            },
         }}
         {...props}
      />
   );
}

export { Toaster };
