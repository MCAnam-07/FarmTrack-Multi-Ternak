import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { Toaster } from 'sonner';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'FarmTrack Multi-Ternak — Integrated Livestock Management System',
    template: '%s | FarmTrack Multi-Ternak',
  },
  description:
    'Sistem informasi manajemen peternakan terpadu untuk pencatatan, pemantauan, analisis performa, HPP, dan sinkronisasi offline pada Unggas, Ruminansia, dan Monogastrik Non-Unggas.',
  manifest: '/manifest.json',
  applicationName: 'FarmTrack Multi-Ternak',
};

export const viewport: Viewport = {
  themeColor: '#166534',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={inter.variable}>
      <body className="min-h-dvh bg-background text-foreground antialiased">
        {children}
        <Toaster richColors position="top-right" closeButton />
      </body>
    </html>
  );
}
