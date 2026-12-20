import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

const cormorantGaramond = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-cormorant',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Every Word Is You',
  description:
    'A quiet interactive portrait woven from readable declarations of love across 52 languages.',
  openGraph: {
    title: 'Every Word Is You',
    description:
      'A quiet interactive portrait woven from readable declarations of love across 52 languages.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Every Word Is You',
    description:
      'A quiet interactive portrait woven from readable declarations of love across 52 languages.',
  },
};

export const viewport: Viewport = {
  themeColor: '#070709',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${jetbrainsMono.variable} ${cormorantGaramond.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="bg-[#070709] text-[#f0f2f5] font-sans antialiased selection:bg-[#f43f5e]/25 selection:text-white overflow-x-hidden"
      >
        {children}
      </body>
    </html>
  );
}
