import React from 'react';

export interface AttendanceIllustProps {
  size?: number;
  className?: string;
}

const baseProps = (size: number, className?: string): React.SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  className,
  'aria-hidden': true,
  focusable: false,
});

/**
 * Tab 1: Check-in & Scan — Biometric viewfinder frame + soft core + checkmark
 */
export const CheckinScanIllust: React.FC<AttendanceIllustProps> = ({ size = 20, className }) => (
  <svg {...baseProps(size, className)}>
    {/* Soft duotone inner badge */}
    <rect x="6" y="6" width="12" height="12" rx="4" fill="currentColor" fillOpacity={0.18} stroke="none" />
    {/* 4 minimalist viewfinder corners */}
    <path d="M4 8V6.2A2.2 2.2 0 0 1 6.2 4H8" />
    <path d="M16 4h1.8A2.2 2.2 0 0 1 20 6.2V8" />
    <path d="M20 16v1.8a2.2 2.2 0 0 1-2.2 2.2H16" />
    <path d="M8 20H6.2A2.2 2.2 0 0 1 4 17.8V16" />
    {/* Crisp verification checkmark */}
    <path d="M9.2 12.2l1.9 1.9 3.8-4.1" />
  </svg>
);

/**
 * Compact Lock illustration — replaces lock emoji on locked tabs & read-only identity
 */
export const LockMiniIllust: React.FC<AttendanceIllustProps> = ({ size = 14, className }) => (
  <svg {...baseProps(size, className)}>
    <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" fill="currentColor" fillOpacity={0.2} />
    <path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7" />
    <circle cx="12" cy="15.2" r="1.1" fill="currentColor" stroke="none" />
  </svg>
);

/**
 * Tab 2: Deadlines — Minimal calendar sheet with top band, binding rings & task lines
 */
export const DeadlineCalendarIllust: React.FC<AttendanceIllustProps> = ({ size = 20, className }) => (
  <svg {...baseProps(size, className)}>
    {/* Top calendar header duotone fill */}
    <path d="M4 8.5C4 6.84 5.34 5.5 7 5.5h10c1.66 0 3 1.34 3 3V10H4V8.5z" fill="currentColor" fillOpacity={0.2} stroke="none" />
    {/* Calendar frame */}
    <rect x="4" y="5.5" width="16" height="14.5" rx="3" />
    {/* Binding rings */}
    <path d="M8.5 3.5v3" />
    <path d="M15.5 3.5v3" />
    {/* Header divider */}
    <path d="M4 10h16" />
    {/* Task rows */}
    <path d="M8 13.5h5" />
    <path d="M8 16.5h3.5" />
    <circle cx="15.8" cy="15" r="1.4" fill="currentColor" fillOpacity={0.28} />
  </svg>
);

/**
 * Tab 3: Setup Face, Passkey & Profile — Identity card with portrait & biometric lines
 */
export const SetupIdentityIllust: React.FC<AttendanceIllustProps> = ({ size = 20, className }) => (
  <svg {...baseProps(size, className)}>
    {/* Soft card body fill */}
    <rect x="3" y="5" width="18" height="14" rx="3" fill="currentColor" fillOpacity={0.16} />
    {/* Portrait head + shoulders */}
    <circle cx="8.7" cy="10.2" r="1.8" fill="currentColor" fillOpacity={0.24} />
    <path d="M5.8 15.6c.5-1.6 1.6-2.3 2.9-2.3s2.4.7 2.9 2.3" />
    {/* Biometric signal / attribute lines */}
    <path d="M14 9.5h4" />
    <path d="M14 12.5h3.2" />
    <path d="M14 15.5h2.2" />
  </svg>
);

/**
 * Tab 4: Lab Kiosk Mode (1:N) — Tabletop kiosk monitor with face frame on screen
 */
export const KioskStandIllust: React.FC<AttendanceIllustProps> = ({ size = 20, className }) => (
  <svg {...baseProps(size, className)}>
    {/* Soft screen fill */}
    <rect x="3.5" y="4" width="17" height="12" rx="2.5" fill="currentColor" fillOpacity={0.16} />
    {/* Face recognition target inside screen */}
    <circle cx="12" cy="9.4" r="2.1" fill="currentColor" fillOpacity={0.22} />
    <path d="M8.8 13.4c.7-1.1 1.8-1.6 3.2-1.6s2.5.5 3.2 1.6" />
    {/* Corner scan ticks */}
    <path d="M6.5 7.5V6.5h1" />
    <path d="M17.5 7.5V6.5h-1" />
    {/* Kiosk stand neck & base */}
    <path d="M12 16v3.5" />
    <path d="M8.5 19.5h7" />
  </svg>
);

/**
 * Tab 5: Admin Dashboard — Minimalist duotone shield with control bars/check
 */
export const AdminShieldIllust: React.FC<AttendanceIllustProps> = ({ size = 20, className }) => (
  <svg {...baseProps(size, className)}>
    <path
      d="M12 3.2l7 2.8v5.3c0 4.5-2.9 7.8-7 9.5-4.1-1.7-7-5-7-9.5V6l7-2.8z"
      fill="currentColor"
      fillOpacity={0.18}
    />
    <path d="M9.4 12.1l1.8 1.8 3.6-3.8" />
  </svg>
);

/**
 * Biometric Vault / Passkey & Face Management — replaces key/lock emoji on management buttons
 */
export const BiometricVaultIllust: React.FC<AttendanceIllustProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="9" cy="12" r="4.2" fill="currentColor" fillOpacity={0.18} />
    <circle cx="9" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <path d="M13.2 12H20" />
    <path d="M17.2 12v2.4" />
    <path d="M19.8 12v1.8" />
  </svg>
);

/**
 * Camera / Face AI minimal duotone illustration
 */
export const FaceCameraIllust: React.FC<AttendanceIllustProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <rect x="4" y="4" width="16" height="16" rx="4.5" fill="currentColor" fillOpacity={0.15} />
    <circle cx="9.2" cy="10.2" r="0.9" fill="currentColor" stroke="none" />
    <circle cx="14.8" cy="10.2" r="0.9" fill="currentColor" stroke="none" />
    <path d="M9.2 14.5c.8.9 1.7 1.3 2.8 1.3s2-.4 2.8-1.3" />
  </svg>
);

/**
 * Fingerprint / Passkey minimal duotone illustration
 */
export const FingerprintWaveIllust: React.FC<AttendanceIllustProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity={0.14} stroke="none" />
    <path d="M7.5 11.8a4.5 4.5 0 0 1 9 0c0 2.6-.5 4.8-1.5 6.4" />
    <path d="M9.8 11.8a2.2 2.2 0 0 1 4.4 0c0 2.2-.4 4.1-1.2 5.6" />
    <path d="M12 11.8c0 1.8-.3 3.4-.9 4.8" />
    <path d="M5.6 10.6a6.5 6.5 0 0 1 12.8 0" />
  </svg>
);
