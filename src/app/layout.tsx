import type { Metadata, Viewport } from 'next';
import './globals.css';
import { QueryProvider } from '@/components/QueryProvider';
import { FinanceProvider } from '@/components/FinanceContext';
import { AppShell } from '@/components/AppShell';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8fafc' },
    { media: '(prefers-color-scheme: dark)', color: '#090d16' },
  ],
};

export const metadata: Metadata = {
  title: 'FinSight — Simple Personal Finance & AI Money Coach',
  description:
    'Private personal finance tracker for spending, bills, loans, savings goals, and AI money tips.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'FinSight',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
};

const themeInitScript = `
(function() {
  try {
    var pref = localStorage.getItem('finance_theme') || 'system';
    var isDark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="font-sans antialiased">
        <QueryProvider>
          <FinanceProvider>
            <AppShell>{children}</AppShell>
          </FinanceProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
