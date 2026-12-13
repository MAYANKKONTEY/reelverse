import './globals.css';

const SITE = process.env.NEXT_PUBLIC_SITE_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000');
const TITLE = 'KONTEYcaty — one taste profile for everything you watch';
const DESCRIPTION = 'Track what you watch on Netflix, Prime Video, YouTube and Crunchyroll. Get movie, series and anime picks that actually fit, and see where to stream them.';

export const metadata = {
  metadataBase: new URL(SITE),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: 'KONTEYcaty',
  openGraph: { type: 'website', siteName: 'KONTEYcaty', title: TITLE, description: DESCRIPTION },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
};

export const viewport = { themeColor: '#07060c', colorScheme: 'dark' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Syne:wght@500;600;700;800&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap"
        />
      </head>
      <body>
        <div className="glow glow-a" aria-hidden />
        <div className="glow glow-b" aria-hidden />
        {children}
      </body>
    </html>
  );
}
