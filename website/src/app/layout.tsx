import type { Metadata } from 'next';
import '@fontsource/fraunces/600.css';
import '@fontsource/fraunces/700.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import './globals.css';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://chiyapuff.com';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Cup of Tea — One cup. Two strangers. Endless possibilities.',
    template: '%s | Cup of Tea',
  },
  description:
    'Cup of Tea is a real-world networking app connecting founders, engineers, designers, and problem-solvers in Nepal and beyond over intentional 45-minute coffee and chiya meetups.',
  keywords: [
    'Cup of Tea',
    'Tea',
    'Nepal startup networking',
    'Kathmandu founders meetup',
    'coffee networking app',
    'co-founder matching Nepal',
    'tech community Nepal',
    'real-world meetup app',
  ],
  authors: [{ name: 'Cup of Tea' }],
  creator: 'Cup of Tea',
  publisher: 'Cup of Tea',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: siteUrl,
    siteName: 'Cup of Tea',
    title: 'Cup of Tea — One cup. Two strangers. Endless possibilities.',
    description:
      'Meet founders, engineers, and builders in your city for purposeful 45-minute chiya and coffee conversations.',
    images: [
      {
        url: '/screenshots/discover-hero.png',
        width: 1080,
        height: 2340,
        alt: 'Cup of Tea mobile app Discover screen',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Cup of Tea — Real-world networking over tea',
    description:
      'Turn online introductions into purposeful 45-minute offline conversations with builders in your city.',
    images: ['/screenshots/discover-hero.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  icons: {
    icon: '/logo.png',
    apple: '/logo.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-cream text-ink font-sans antialiased selection:bg-chai/20"
      >
        {children}
      </body>
    </html>
  );
}
