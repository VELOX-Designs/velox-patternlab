export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" className="shrink-0">
      <defs>
        <linearGradient id="lg-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#17191f" /><stop offset="1" stopColor="#0a0b0e" /></linearGradient>
        <linearGradient id="lg-l" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stopColor="#8ef59a" /><stop offset="1" stopColor="#22b45a" /></linearGradient>
        <linearGradient id="lg-r" x1="1" y1="0" x2="0.65" y2="1"><stop offset="0" stopColor="#c9d47a" /><stop offset="1" stopColor="#6f7d3a" /></linearGradient>
        <clipPath id="lg-clip"><rect x="8" y="8" width="496" height="496" rx="116" /></clipPath>
      </defs>
      <rect x="8" y="8" width="496" height="496" rx="116" fill="url(#lg-bg)" />
      <g clipPath="url(#lg-clip)" opacity=".22">
    <path d="M-10 70c40-30 90-10 120 10s70 0 90-20 60-20 70 10-20 50-60 55-60 30-100 25-80-10-120-30z" fill="#3ddc84"/>
    <path d="M330 40c40-10 80 10 110 30s60 10 80 40-10 60-50 60-50-20-80-20-60-10-70-40 0-60 10-70z" fill="#9aa65a"/>
    <path d="M-20 300c30-20 70-30 100-10s40 50 70 60 30 50 0 70-80 10-110-10-80-20-80-60 0-40 20-50z" fill="#9aa65a"/>
    <path d="M320 330c30-30 90-40 130-20s80 40 70 80-50 70-100 70-90-10-110-40-10-60 10-90z" fill="#3ddc84"/>
    <path d="M160 440c30-20 90-20 120 0s30 60-10 70-100 10-120-10-20-40 10-60z" fill="#5a4630"/>
  </g>
      <path d="M302 126 L384 126 L282 396 L230 396 Z" fill="url(#lg-r)" />
      <path d="M128 126 L210 126 L282 396 L230 396 Z" fill="url(#lg-l)" />
      <rect x="9.5" y="9.5" width="493" height="493" rx="114.5" fill="none" stroke="#3ddc84" strokeOpacity=".35" strokeWidth="3" />
    </svg>
  );
}
