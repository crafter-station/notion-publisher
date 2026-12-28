import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import './dispatch.css';
import { AppNav } from '../components/app-nav';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Open Publisher · Tu espacio de publicación',
  description: 'Prepara, adapta y coordina contenido para cada canal.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <a
          href="#main-content"
          className="op-skip-link"
          data-skip-link="true"
        >
          Skip to main content
        </a>
        <AppNav />
        <main id="main-content" tabIndex={-1} className="op-main-landmark">
          {children}
        </main>
      </body>
    </html>
  );
}
