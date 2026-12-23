import type { Metadata, Viewport } from 'next';
import { Barlow, Barlow_Condensed } from 'next/font/google';
import './globals.css';
import BottomNav from '@/components/layout/BottomNav';
import SideRail from '@/components/layout/SideRail';
import ThemeSync, { themeBootScript } from '@/components/layout/ThemeSync';
import { ToastProvider } from '@/components/ui/Toast';
import AppUpdates from '@/components/pwa/AppUpdates';
import KeepRoutes from '@/components/pwa/KeepRoutes';
import OfflineNotice from '@/components/pwa/OfflineNotice';
import { installBootScript } from '@/hooks/useInstall';

const barlow = Barlow({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-barlow',
});

const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-barlow-condensed',
});

export const metadata: Metadata = {
  title: { default: 'TransMi — Rutas de Bogotá', template: '%s · TransMi' },
  description: 'Planea tus viajes, mira los buses en vivo y pregúntale al asistente sobre el sistema de transporte de Bogotá',
  keywords: ['TransMilenio', 'Bogotá', 'transporte público', 'rutas', 'SITP', 'buses', 'planeador'],
  manifest: '/manifest.json',
  icons: {
    icon: { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    apple: '/apple-touch-icon.png',
  },
  appleWebApp: {
    capable: true,
    // "black-translucent" always writes the time and battery in white, unreadable on the light theme
    statusBarStyle: 'default',
    title: 'TransMi',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CO" className={`${barlow.variable} ${barlowCondensed.variable}`} suppressHydrationWarning>
      <head>
        {/* One each: they come from client files, so here they're references and can't be joined */}
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <script dangerouslySetInnerHTML={{ __html: installBootScript }} />
      </head>
      <body className="font-sans antialiased">
        <ThemeSync />
        <ToastProvider>
          <SideRail />
          <div className="min-h-dvh max-w-lg mx-auto relative lg:max-w-none lg:mx-0 lg:pl-[var(--rail)]">
            {children}
          </div>
          <BottomNav />
          <OfflineNotice />
          <AppUpdates />
          <KeepRoutes />
        </ToastProvider>
      </body>
    </html>
  );
}
