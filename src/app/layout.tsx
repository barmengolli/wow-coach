import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/archivo/wdth.css';
import './globals.css';

export const metadata: Metadata = { title: 'WoW Coach', robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: '#1c2136' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
