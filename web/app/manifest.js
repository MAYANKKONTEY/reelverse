export default function manifest() {
  return {
    name: 'KONTEYcaty',
    short_name: 'KONTEYcaty',
    description: 'One taste profile for everything you watch, and picks for what to watch next.',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#001233',
    theme_color: '#001233',
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
