import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
}

export const TeamHubIllust: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="9" cy="8" r="3" stroke="currentColor" strokeWidth="1.7" />
    <circle cx="16.5" cy="9" r="2.2" stroke="currentColor" strokeWidth="1.6" />
    <path d="M3.5 19c.6-3.1 2.8-4.8 5.5-4.8s4.9 1.7 5.5 4.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M15.2 14.6c2.1.2 3.8 1.6 4.3 4.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const TeamScheduleIllust: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="4.5" width="18" height="16.5" rx="3" stroke="currentColor" strokeWidth="1.7" />
    <path d="M3 9.5h18" stroke="currentColor" strokeWidth="1.6" />
    <path d="M8 2.8v3.2M16 2.8v3.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <rect x="7" y="12.5" width="3" height="2.4" rx="0.7" fill="currentColor" opacity="0.75" />
    <rect x="12" y="12.5" width="5" height="2.4" rx="0.7" fill="currentColor" opacity="0.45" />
    <rect x="7" y="16.3" width="6" height="2.1" rx="0.7" fill="currentColor" opacity="0.45" />
  </svg>
);

export const TeamTasksIllust: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="3.5" width="16" height="17" rx="3" stroke="currentColor" strokeWidth="1.7" />
    <path d="M7.8 9.2l1.4 1.4 2.6-2.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M13.5 9.2h3.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M7.8 14.8l1.4 1.4 2.6-2.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M13.5 14.8h3.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

export const TeamBellIllust: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M6.5 10.2a5.5 5.5 0 0 1 11 0c0 3.7 1.3 5.2 2 6H4.5c.7-.8 2-2.3 2-6Z"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M10 18.8a2.2 2.2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

export const TeamBotIllust: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 3.2v2.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <circle cx="12" cy="2.6" r="1.1" fill="currentColor" />
    <rect x="4" y="6" width="16" height="12.5" rx="3.5" stroke="currentColor" strokeWidth="1.7" />
    <circle cx="9.2" cy="11.5" r="1.25" fill="currentColor" />
    <circle cx="14.8" cy="11.5" r="1.25" fill="currentColor" />
    <path d="M9.2 15.2h5.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M2.5 11.2v2.4M21.5 11.2v2.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M9 20.8h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const TeamLockShieldIllust: React.FC<IconProps> = ({ size = 56, className }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <circle cx="32" cy="32" r="28" stroke="currentColor" strokeWidth="1.4" opacity="0.22" strokeDasharray="4 4" />
    <path
      d="M32 10 50 17v13c0 11.4-7.6 19.8-18 24-10.4-4.2-18-12.6-18-24V17l18-7Z"
      stroke="currentColor"
      strokeWidth="2"
      fill="currentColor"
      fillOpacity="0.06"
    />
    <rect x="24.5" y="29" width="15" height="12" rx="3" stroke="currentColor" strokeWidth="1.9" />
    <path d="M28 29v-3.5a4 4 0 0 1 8 0V29" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    <circle cx="32" cy="34.8" r="1.5" fill="currentColor" />
  </svg>
);

export const SlotTimeIllust: React.FC<{ slotKey: string; size?: number }> = ({
  slotKey,
  size = 16,
}) => {
  if (slotKey === 'morning' || slotKey === 'noon') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
        <path
          d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M18.4 5.6l-1.7 1.7M7.3 16.7l-1.7 1.7"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (slotKey === 'afternoon' || slotKey === 'afternoon2') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 16.5h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M7.5 16.5a4.5 4.5 0 0 1 9 0" stroke="currentColor" strokeWidth="1.8" />
        <path d="M12 6.5v2.2M6.2 9.2l1.6 1.5M17.8 9.2l-1.6 1.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18.5 14.6A6.8 6.8 0 0 1 9.4 5.5a6.8 6.8 0 1 0 9.1 9.1Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
};
