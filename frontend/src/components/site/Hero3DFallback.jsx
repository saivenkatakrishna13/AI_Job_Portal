import React from "react";

/*
  Static gradient fallback for the 3D hero. No three.js import, so it can be
  loaded eagerly while the real scene is code-split.
  Used for no WebGL, small screens and reduced motion.
*/
const Hero3DFallback = ({ className = "" }) => (
  <div aria-hidden="true" className={`relative h-full w-full overflow-hidden ${className}`}>
    <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_40%,rgba(79,124,255,0.35),transparent_55%),radial-gradient(circle_at_80%_55%,rgba(139,92,246,0.35),transparent_55%)]" />
    <svg viewBox="0 0 600 320" className="absolute inset-0 h-full w-full" fill="none">
      <path d="M90 190 Q 300 40 510 190" stroke="url(#bridgeGradient)" strokeWidth="2" strokeDasharray="4 8" />
      <defs>
        <linearGradient id="bridgeGradient" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#4f7cff" />
          <stop offset="100%" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      {[
        [90, 190], [70, 165], [110, 160], [80, 215], [120, 210], [60, 190],
        [510, 190], [530, 165], [490, 160], [520, 215], [480, 210], [540, 190],
      ].map(([cx, cy], index) => (
        <circle
          key={index}
          cx={cx}
          cy={cy}
          r={index % 3 === 0 ? 4 : 2.5}
          fill={index < 6 ? "#4f7cff" : "#8b5cf6"}
          opacity={0.85}
        />
      ))}
    </svg>
  </div>
);

export default Hero3DFallback;
