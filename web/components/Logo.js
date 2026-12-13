// The KONTEYcaty mark: a cat with a play button for a face.
export function CatMark({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 128 128" aria-hidden="true" className="cat-mark">
      <defs>
        <linearGradient id="kc-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4a9ff5" />
          <stop offset="0.55" stopColor="#0466c8" />
          <stop offset="1" stopColor="#023e7d" />
        </linearGradient>
      </defs>
      <path fill="url(#kc-mark)" d="M18 56 L24 10 Q25 6 29 8 L54 30 Q64 27 74 30 L99 8 Q103 6 104 10 L110 56 Q116 68 114 82 Q109 116 64 118 Q19 116 14 82 Q12 68 18 56 Z" />
      <path fill="#fff" d="M52 60 Q52 54 57 57 L83 72 Q88 75 83 78 L57 93 Q52 96 52 90 Z" />
      <g stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.85">
        <path d="M22 78 L40 81" /><path d="M23 93 L40 89" /><path d="M106 78 L88 81" /><path d="M105 93 L88 89" />
      </g>
    </svg>
  );
}

export function Logo({ href = '/' }) {
  return (
    <a className="logo" href={href} aria-label="KONTEYcaty home">
      <CatMark />
      <span>KONTEY<span className="lc">caty</span></span>
    </a>
  );
}
