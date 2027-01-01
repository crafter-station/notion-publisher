import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import './dispatch.css';
import './composer-unified.css';
import './studio-shell.css';
import './channels-integrations.css';
import './composer-ai.css';
import './agents.css';
import './channel-clone.css';
import { StudioShell } from '../components/app-nav';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Open Publisher · Publishing studio',
  description: 'Draft, preview, and schedule posts across your channels.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" data-theme="dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try {
              if (localStorage.getItem('op-theme') === 'light') {
                document.documentElement.dataset.theme = 'light';
                document.documentElement.classList.remove('dark');
              }
              if (localStorage.getItem('open-publisher:sidebar-collapsed') === '1') {
                document.documentElement.dataset.sidebarCollapsed = 'true';
              }
            } catch {}`,
          }}
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <StudioShell>
          <main id="main-content" tabIndex={-1} className="op-main-landmark">
            {children}
          </main>
        </StudioShell>
      </body>
    </html>
  );
}
