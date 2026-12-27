import type { Metadata, Viewport } from 'next';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import { Toaster } from '@/components/ui/Toaster';
import { themeBootScript } from '@/lib/theme';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'EditSimple HR', template: '%s · EditSimple HR' },
  description: 'Internal HR portal for EditSimple',
  robots: { index: false, follow: false },
  applicationName: 'EditSimple HR',
  appleWebApp: { capable: true, title: 'EditSimple HR', statusBarStyle: 'default' },
};

// Run server code in Mumbai, next to the Supabase database (ap-south-1).
export const preferredRegion = 'bom1';

export const viewport: Viewport = { themeColor: [{ media: '(prefers-color-scheme: light)', color: '#FFFFFF' }, { media: '(prefers-color-scheme: dark)', color: '#0D1525' }], width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="font-sans">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
