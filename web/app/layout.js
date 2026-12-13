import localFont from 'next/font/local';
import './globals.css';

// Self-hosted (SIL Open Font License, see app/fonts/OFL.txt): no third-party font requests.
const display = localFont({ src: './fonts/bricolage-grotesque.woff2', variable: '--font-display', weight: '200 800', display: 'swap' });
const body = localFont({ src: './fonts/geist.woff2', variable: '--font-body', weight: '100 900', display: 'swap' });
const pixel = localFont({ src: './fonts/silkscreen.woff2', variable: '--font-pixel', weight: '400', display: 'swap' });

const SITE = process.env.NEXT_PUBLIC_SITE_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000');
const TITLE = 'KONTEYcaty — your taste, every platform, what to watch next';
const DESCRIPTION = 'A Chrome extension notes what you watch on Netflix, Prime Video, YouTube and Crunchyroll. The site learns your genres, languages and favourite creators, and picks movies, series and anime that fit, with a reason for each.';

export const metadata = {
  metadataBase: new URL(SITE),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: 'KONTEYcaty',
  openGraph: { type: 'website', siteName: 'KONTEYcaty', title: TITLE, description: DESCRIPTION },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
};

export const viewport = { themeColor: '#001233', colorScheme: 'dark' };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${pixel.variable}`}>
      <body>{children}</body>
    </html>
  );
}
