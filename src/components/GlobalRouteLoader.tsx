import React from 'react';
import './global-loader.css';

interface GlobalRouteLoaderProps {
  visible: boolean;
  label: string;
}

export const GlobalRouteLoader: React.FC<GlobalRouteLoaderProps> = ({ visible, label }) => {
  if (!visible) return null;

  return (
    <div className="ff-loader-overlay" role="status" aria-live="polite" aria-label={label}>
      <div className="ff-loader-card">
        <div className="ff-loader-sys" aria-hidden="true">
          <div className="ff-loader-orbit" style={{ '--d': '114px', '--tilt': '-18deg' } as React.CSSProperties}>
            <div className="ff-loader-spin" style={{ '--dur': '1.6s' } as React.CSSProperties}>
              <span className="ff-loader-planet" style={{ '--dot': '#8ba3c5' } as React.CSSProperties} />
            </div>
          </div>
          <div className="ff-loader-orbit" style={{ '--d': '84px', '--tilt': '24deg' } as React.CSSProperties}>
            <div className="ff-loader-spin" style={{ '--dur': '2.1s' } as React.CSSProperties}>
              <span className="ff-loader-planet" style={{ '--dot': '#f0ecdd' } as React.CSSProperties} />
            </div>
          </div>
          <div className="ff-loader-orbit" style={{ '--d': '60px', '--tilt': '-54deg' } as React.CSSProperties}>
            <div className="ff-loader-spin" style={{ '--dur': '1.35s' } as React.CSSProperties}>
              <span className="ff-loader-planet" style={{ '--dot': '#495b7d' } as React.CSSProperties} />
            </div>
          </div>
          <span className="ff-loader-core" />
        </div>
        <p className="ff-loader-title">F3DN · 25152</p>
        <p className="ff-loader-sub">{label}</p>
      </div>
    </div>
  );
};
