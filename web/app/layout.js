import './globals.css';

export const metadata = {
  title: 'KONTEYcaty — one taste profile for everything you watch',
  description: 'Track what you watch on Netflix, Prime Video, YouTube and Crunchyroll. Get movie, series and anime picks that actually fit.',
};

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
