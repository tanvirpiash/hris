'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'theme';
/** Light by default; follows the user's choice afterwards. */
const DEFAULT_THEME: Theme = 'light';
const THEME_EVENT = 'app-theme-change';

/**
 * Inline, render-blocking script for <head>: applies the stored/system theme before first paint
 * so there is no flash of the wrong theme.
 */
export const themeScript = `(function(){try{var t=localStorage.getItem('${STORAGE_KEY}')||'light';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var e=document.documentElement;e.classList.toggle('dark',d);e.style.colorScheme=d?'dark':'light';}catch(_){}})();`;

const isTheme = (v: string | null): v is Theme => v === 'light' || v === 'dark' || v === 'system';

function readTheme(): Theme {
   try {
      const v = localStorage.getItem(STORAGE_KEY);
      return isTheme(v) ? v : DEFAULT_THEME;
   } catch {
      return DEFAULT_THEME;
   }
}

const media = () => window.matchMedia('(prefers-color-scheme: dark)');

function subscribe(onChange: () => void) {
   const mq = media();
   window.addEventListener(THEME_EVENT, onChange);
   window.addEventListener('storage', onChange);
   mq.addEventListener('change', onChange);
   return () => {
      window.removeEventListener(THEME_EVENT, onChange);
      window.removeEventListener('storage', onChange);
      mq.removeEventListener('change', onChange);
   };
}

function resolve(theme: Theme): ResolvedTheme {
   if (theme === 'system') return media().matches ? 'dark' : 'light';
   return theme;
}

type ThemeContextValue = { theme: Theme; resolvedTheme: ResolvedTheme; setTheme: (t: Theme) => void };

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
   const theme = useSyncExternalStore(subscribe, readTheme, () => DEFAULT_THEME);
   const resolvedTheme = useSyncExternalStore(
      subscribe,
      () => resolve(readTheme()),
      () => 'light' as ResolvedTheme,
   );

   // Keep <html> in sync (theme picked in this tab, another tab, or the OS setting changed).
   useEffect(() => {
      const root = document.documentElement;
      root.classList.toggle('dark', resolvedTheme === 'dark');
      root.style.colorScheme = resolvedTheme;
   }, [resolvedTheme]);

   const setTheme = useCallback((next: Theme) => {
      try {
         localStorage.setItem(STORAGE_KEY, next);
      } catch {
         // storage unavailable (private mode): still apply for this page
      }
      window.dispatchEvent(new Event(THEME_EVENT));
   }, []);

   const value = useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme]);
   return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme() {
   const ctx = useContext(ThemeContext);
   if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
   return ctx;
}
