import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'SketchSync — Remote Whiteboard',
  description: 'A real-time collaborative whiteboard. Use your phone as a wireless pen tablet. Draw on mobile, see it on desktop — instantly.',
  keywords: ['whiteboard', 'drawing', 'collaborative', 'remote', 'touch', 'sketch', 'real-time'],
  authors: [{ name: 'SketchSync' }],
  openGraph: {
    title: 'SketchSync — Remote Whiteboard',
    description: 'Use your phone as a wireless pen tablet. Draw on mobile, see it on desktop.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="antialiased" style={{ fontFamily: 'var(--font-inter), system-ui, sans-serif' }}>
        {children}
      </body>
    </html>
  );
}
