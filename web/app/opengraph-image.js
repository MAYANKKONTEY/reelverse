import { ImageResponse } from 'next/og';

export const alt = 'KONTEYcaty: one taste profile for everything you watch';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const CAT = 'M18 56 L24 10 Q25 6 29 8 L54 30 Q64 27 74 30 L99 8 Q103 6 104 10 L110 56 Q116 68 114 82 Q109 116 64 118 Q19 116 14 82 Q12 68 18 56 Z';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 90px', backgroundColor: '#001233', backgroundImage: 'radial-gradient(circle at 15% 10%, #0353a4 0%, #001233 58%)', color: '#eef1f6' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
          <svg width="120" height="120" viewBox="0 0 128 128">
            <defs>
              <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#4a9ff5" />
                <stop offset="0.55" stopColor="#0466c8" />
                <stop offset="1" stopColor="#023e7d" />
              </linearGradient>
            </defs>
            <path fill="url(#g)" d={CAT} />
            <path fill="#fff" d="M52 60 Q52 54 57 57 L83 72 Q88 75 83 78 L57 93 Q52 96 52 90 Z" />
          </svg>
          <div style={{ display: 'flex', fontSize: 64, fontWeight: 800, letterSpacing: 6 }}>
            KONTEY<span style={{ color: '#4a9ff5', letterSpacing: 1 }}>caty</span>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', fontSize: 76, fontWeight: 800, lineHeight: 1.02, marginTop: 48, letterSpacing: -2 }}>
          <span>Watch anywhere.</span>
          <span style={{ color: '#4a9ff5' }}>Know what’s next.</span>
        </div>
        <div style={{ display: 'flex', fontSize: 28, color: '#979dac', marginTop: 34 }}>
          Netflix · Prime Video · Crunchyroll · YouTube → one taste profile
        </div>
      </div>
    ),
    size,
  );
}
