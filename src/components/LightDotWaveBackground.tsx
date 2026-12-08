import React from 'react';

// Pure GPU-composited CSS "Plasma" background for Light Mode
// Eliminates Windows Chrome ANGLE/DirectComposition WebGL scroll-tearing completely
// Exact 5 preset colors: #003454, #00669d, #2998dd, #72c0f8, #def1ff
export const LightDotWaveBackground: React.FC = () => {
  return (
    <div aria-hidden="true" className="f3-bg-stage f3-bg-plasma">
      <div className="f3-plasma-orb f3-p1" />
      <div className="f3-plasma-orb f3-p2" />
      <div className="f3-plasma-orb f3-p3" />
      <div className="f3-plasma-orb f3-p4" />
      <div className="f3-plasma-orb f3-p5" />
    </div>
  );
};
