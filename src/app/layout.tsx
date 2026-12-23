import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { themeScript } from '@/components/theme/theme-provider';
import { cn } from '@/lib/utils';
import './globals.css';
import { Providers } from './providers';

// One friendly sans for everything (people-first, not a console).
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-jakarta' });

const description =
   'People-first HR information system: employee profiles, records and documents, with an HR directory for the whole company.';

/** Absolute base for social-card URLs: the production domain on Vercel, localhost in dev. */
const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
   ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
   : (process.env.BETTER_AUTH_URL ?? 'http://localhost:3000');

// Icons, the web manifest and the social card come from the file conventions in this folder:
// favicon.ico, icon.svg, apple-icon.png, manifest.ts, opengraph-image.png, twitter-image.png.
export const metadata: Metadata = {
   metadataBase: new URL(siteUrl),
   title: { default: 'HRIS', template: '%s · HRIS' },
   description,
   applicationName: 'HRIS',
   openGraph: {
      type: 'website',
      siteName: 'HRIS',
      title: 'HRIS',
      description,
      locale: 'en_US',
   },
   twitter: { card: 'summary_large_image', title: 'HRIS', description },
   appleWebApp: { title: 'HRIS', statusBarStyle: 'black-translucent' },
   formatDetection: { telephone: false },
};

/** Browser chrome colour: matches the top navigation bar. */
export const viewport: Viewport = {
   themeColor: [
      { media: '(prefers-color-scheme: light)', color: '#ffffff' },
      { media: '(prefers-color-scheme: dark)', color: '#1b1620' },
   ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
   return (
      <html lang='en' suppressHydrationWarning>
         <head>
            {/* Applies the saved / system theme before first paint (no flash). */}
            {/* oxlint-disable-next-line react/no-danger */}
            <script dangerouslySetInnerHTML={{ __html: themeScript }} />
         </head>
         <body
            className={cn(
               'bg-background font-sans text-foreground antialiased w-screen h-screen overflow-hidden',
               jakarta.variable,
            )}
         >
            <Providers>{children}</Providers>
         </body>
      </html>
   );
}
