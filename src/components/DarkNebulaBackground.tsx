import React from 'react';

// Pure GPU-composited SVG/CSS "Strands" background for Dark Mode
// Eliminates Windows Chrome ANGLE/DirectComposition WebGL scroll-tearing completely
// Exact 8 preset colors: #002e49, #004469, #0075af, #549ed1, #add9fa, #0067f8, #3800ff, #00ffcf
export const DarkNebulaBackground: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="f3-bg-stage f3-bg-strands"
    >
      {/* Ambient deep glow washes */}
      <div className="f3-strand-glow f3-strand-glow-1" />
      <div className="f3-strand-glow f3-strand-glow-2" />
      <div className="f3-strand-glow f3-strand-glow-3" />

      {/* 8 luminous flowing ribbon strands */}
      <svg
        className="f3-strands-svg"
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <filter id="f3-strand-blur-sm" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="8" />
          </filter>
          <filter id="f3-strand-blur-lg" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="24" />
          </filter>
          <linearGradient id="f3-s1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#002e49" stopOpacity="0" />
            <stop offset="30%" stopColor="#004469" stopOpacity="0.9" />
            <stop offset="70%" stopColor="#0075af" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#002e49" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="f3-s2" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0067f8" stopOpacity="0" />
            <stop offset="35%" stopColor="#0075af" stopOpacity="0.95" />
            <stop offset="68%" stopColor="#549ed1" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#add9fa" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="f3-s3" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3800ff" stopOpacity="0" />
            <stop offset="32%" stopColor="#0067f8" stopOpacity="0.9" />
            <stop offset="66%" stopColor="#add9fa" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#00ffcf" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="f3-s4" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00ffcf" stopOpacity="0" />
            <stop offset="38%" stopColor="#00ffcf" stopOpacity="0.72" />
            <stop offset="72%" stopColor="#549ed1" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#3800ff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Soft volumetric halo layer */}
        <g filter="url(#f3-strand-blur-lg)" opacity="0.58" fill="none" strokeLinecap="round">
          <path className="f3-ribbon f3-r1" d="M-200 620 C 260 440, 640 760, 1120 460 S 1580 340, 1850 480" stroke="url(#f3-s2)" strokeWidth="52" />
          <path className="f3-ribbon f3-r2" d="M-200 420 C 280 620, 720 260, 1180 540 S 1560 660, 1850 380" stroke="url(#f3-s3)" strokeWidth="48" />
          <path className="f3-ribbon f3-r3" d="M-200 280 C 320 180, 680 540, 1140 310 S 1540 190, 1850 340" stroke="url(#f3-s4)" strokeWidth="40" />
        </g>

        {/* Crisp luminous strand cores with flowing energy pulses */}
        <g filter="url(#f3-strand-blur-sm)" opacity="0.92" fill="none" strokeLinecap="round">
          <path className="f3-ribbon f3-r1" d="M-200 620 C 260 440, 640 760, 1120 460 S 1580 340, 1850 480" stroke="url(#f3-s1)" strokeWidth="14" />
          <path className="f3-ribbon f3-r2" d="M-200 480 C 240 320, 680 650, 1160 390 S 1560 280, 1850 440" stroke="url(#f3-s2)" strokeWidth="10" />
          <path className="f3-ribbon f3-r3" d="M-200 420 C 280 620, 720 260, 1180 540 S 1560 660, 1850 380" stroke="url(#f3-s3)" strokeWidth="11" />
          <path className="f3-ribbon f3-r4" d="M-200 280 C 320 180, 680 540, 1140 310 S 1540 190, 1850 340" stroke="url(#f3-s4)" strokeWidth="9" />
          <path className="f3-ribbon f3-r2" d="M-200 720 C 340 540, 760 820, 1220 560 S 1580 460, 1850 610" stroke="#3800ff" strokeOpacity="0.68" strokeWidth="8" />
          <path className="f3-ribbon f3-r4" d="M-200 210 C 300 360, 740 120, 1190 360 S 1540 440, 1850 240" stroke="#add9fa" strokeOpacity="0.72" strokeWidth="7" />

          {/* Traveling electric energy pulses along strands */}
          <path className="f3-ribbon f3-r1 f3-pulse-a" d="M-200 480 C 240 320, 680 650, 1160 390 S 1560 280, 1850 440" stroke="#00ffcf" strokeOpacity="0.82" strokeWidth="4.5" strokeDasharray="240 960" />
          <path className="f3-ribbon f3-r3 f3-pulse-b" d="M-200 420 C 280 620, 720 260, 1180 540 S 1560 660, 1850 380" stroke="#add9fa" strokeOpacity="0.86" strokeWidth="4" strokeDasharray="190 1010" />
          <path className="f3-ribbon f3-r2 f3-pulse-c" d="M-200 280 C 320 180, 680 540, 1140 310 S 1540 190, 1850 340" stroke="#0067f8" strokeOpacity="0.9" strokeWidth="5" strokeDasharray="260 940" />
        </g>
      </svg>
    </div>
  );
};
