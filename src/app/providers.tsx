'use client';
import { ThemeProvider } from '@/components/theme/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { TRPCReactProvider } from '@/trpc/react';

export function Providers({ children }: { children: React.ReactNode }) {
   return (
      <ThemeProvider>
         <TRPCReactProvider>
            <TooltipProvider>
               {children}
               <Toaster richColors closeButton />
            </TooltipProvider>
         </TRPCReactProvider>
      </ThemeProvider>
   );
}
