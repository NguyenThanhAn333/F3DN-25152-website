import React from 'react';

export type MinimalIllustName =
  | 'book'
  | 'trophy'
  | 'globe'
  | 'handshake'
  | 'camera'
  | 'search'
  | 'chat'
  | 'calendar'
  | 'chart'
  | 'clipboard'
  | 'user'
  | 'users'
  | 'gear'
  | 'palette'
  | 'lock'
  | 'key'
  | 'fingerprint'
  | 'school'
  | 'laptop'
  | 'pin'
  | 'target'
  | 'rocket'
  | 'flame'
  | 'bolt'
  | 'robot'
  | 'ruler'
  | 'wrench'
  | 'note'
  | 'clip'
  | 'warning'
  | 'trash'
  | 'video'
  | 'folder'
  | 'cat'
  | 'eye'
  | 'flag'
  | 'monitor'
  | 'sparkles'
  | 'check'
  | 'star'
  | 'heart'
  | 'keypad'
  | 'ban';

interface MinimalIllustProps {
  name: MinimalIllustName;
  size?: number;
  className?: string;
}

/**
 * Unified minimal duotone SVG illustrations replacing raw emoji icons across the site.
 */
export const MinimalIllust: React.FC<MinimalIllustProps> = ({
  name,
  size = 15,
  className = 'inline-block align-[-0.18em] shrink-0',
}) => {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true as const,
  };

  switch (name) {
    case 'book':
      return (
        <svg {...common}>
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z" fill="currentColor" fillOpacity="0.1" />
          <path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20" />
          <path d="M9 7.5h6M9 11h4" />
        </svg>
      );
    case 'trophy':
      return (
        <svg {...common}>
          <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" fill="currentColor" fillOpacity="0.12" />
          <path d="M7 6H4.5a2 2 0 0 0 0 4H7M17 6h2.5a2 2 0 0 1 0 4H17" />
          <path d="M12 14v4M8.5 20h7M10 18h4" />
        </svg>
      );
    case 'globe':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.08" />
          <ellipse cx="12" cy="12" rx="4" ry="9" />
          <path d="M3.5 9.5h17M3.5 14.5h17" />
        </svg>
      );
    case 'handshake':
      return (
        <svg {...common}>
          <path d="M3 11.5 7.5 7h4l2 2h3l4.5 4.5-3 3-3-3" fill="currentColor" fillOpacity="0.1" />
          <path d="m7.5 14.5 3.5 3.5a1.5 1.5 0 0 0 2.1 0l4.9-4.9" />
          <path d="m3 11.5 4.5 4.5" />
        </svg>
      );
    case 'camera':
      return (
        <svg {...common}>
          <rect x="3" y="6.5" width="18" height="13" rx="3" fill="currentColor" fillOpacity="0.1" />
          <path d="M8.5 6.5 10 4h4l1.5 2.5" />
          <circle cx="12" cy="13" r="3.2" />
        </svg>
      );
    case 'search':
      return (
        <svg {...common}>
          <circle cx="10.8" cy="10.8" r="6.3" fill="currentColor" fillOpacity="0.1" />
          <path d="m15.6 15.6 4.4 4.4" />
        </svg>
      );
    case 'chat':
      return (
        <svg {...common}>
          <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 3.5V16H6.5A2.5 2.5 0 0 1 4 13.5v-7Z" fill="currentColor" fillOpacity="0.1" />
          <path d="M8.5 9.5h7M8.5 12.5h4.5" />
        </svg>
      );
    case 'calendar':
      return (
        <svg {...common}>
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.8" fill="currentColor" fillOpacity="0.08" />
          <path d="M3.5 9.8h17M8 3.2v3M16 3.2v3" />
          <rect x="7.5" y="12.5" width="3" height="2.4" rx="0.6" fill="currentColor" stroke="none" />
          <rect x="12.5" y="12.5" width="4" height="2.4" rx="0.6" fill="currentColor" fillOpacity="0.5" stroke="none" />
        </svg>
      );
    case 'chart':
      return (
        <svg {...common}>
          <path d="M4 19.5h16" />
          <rect x="6" y="11" width="3" height="8.5" rx="0.8" fill="currentColor" fillOpacity="0.2" />
          <rect x="10.5" y="7" width="3" height="12.5" rx="0.8" fill="currentColor" fillOpacity="0.35" />
          <rect x="15" y="4.5" width="3" height="15" rx="0.8" fill="currentColor" fillOpacity="0.15" />
        </svg>
      );
    case 'clipboard':
      return (
        <svg {...common}>
          <rect x="5" y="4.5" width="14" height="16.5" rx="2.5" fill="currentColor" fillOpacity="0.08" />
          <path d="M9 4.5V3.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 3.5v1" />
          <path d="M8.5 10.5h7M8.5 14h7M8.5 17.5h4.5" />
        </svg>
      );
    case 'user':
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="3.4" fill="currentColor" fillOpacity="0.12" />
          <path d="M5 19.5c.8-3.5 3.3-5.3 7-5.3s6.2 1.8 7 5.3" />
        </svg>
      );
    case 'users':
      return (
        <svg {...common}>
          <circle cx="9" cy="8.2" r="3" fill="currentColor" fillOpacity="0.12" />
          <circle cx="16.5" cy="9.2" r="2.2" />
          <path d="M3.5 19.2c.6-3.1 2.8-4.8 5.5-4.8s4.9 1.7 5.5 4.8" />
          <path d="M15.2 14.8c2.1.2 3.8 1.6 4.3 4.4" />
        </svg>
      );
    case 'gear':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3.2" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 3v2.2M12 18.8V21M4.8 7.5l1.9 1.1M17.3 15.4l1.9 1.1M4.8 16.5l1.9-1.1M17.3 8.6l1.9-1.1M3 12h2.2M18.8 12H21" />
          <circle cx="12" cy="12" r="6.8" strokeDasharray="3.2 2.4" />
        </svg>
      );
    case 'palette':
      return (
        <svg {...common}>
          <path d="M12 3.5a8.5 8.5 0 1 0 0 17h1.4a2.2 2.2 0 0 0 1.6-3.7 1.8 1.8 0 0 1 1.3-3.1h1.7A4.2 4.2 0 0 0 20.5 10 8.5 8.5 0 0 0 12 3.5Z" fill="currentColor" fillOpacity="0.1" />
          <circle cx="8.2" cy="10.2" r="1" fill="currentColor" stroke="none" />
          <circle cx="11.5" cy="7.8" r="1" fill="currentColor" stroke="none" />
          <circle cx="15.2" cy="9.4" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'lock':
      return (
        <svg {...common}>
          <rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor" fillOpacity="0.1" />
          <path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" />
          <circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'key':
      return (
        <svg {...common}>
          <circle cx="8.5" cy="12" r="4" fill="currentColor" fillOpacity="0.12" />
          <path d="M12.5 12H21M18 12v3M20.5 12v2.2" />
        </svg>
      );
    case 'fingerprint':
      return (
        <svg {...common}>
          <path d="M12 11a4 4 0 0 0-4 4v2.5" />
          <path d="M16 17.5V15a4 4 0 0 0-1.1-2.8" />
          <path d="M7.5 7.6A6.5 6.5 0 0 1 18.5 12v5" />
          <path d="M5.5 17v-5A6.5 6.5 0 0 1 12 5.5" />
          <path d="M12 14.5v4" />
        </svg>
      );
    case 'school':
      return (
        <svg {...common}>
          <path d="M3 10.5 12 5l9 5.5" />
          <path d="M5 10.5V19h14v-8.5" fill="currentColor" fillOpacity="0.08" />
          <path d="M10 19v-4.5h4V19M3 19h18" />
        </svg>
      );
    case 'laptop':
      return (
        <svg {...common}>
          <rect x="4.5" y="5" width="15" height="10.5" rx="2" fill="currentColor" fillOpacity="0.1" />
          <path d="M2.5 18.5h19" />
        </svg>
      );
    case 'pin':
      return (
        <svg {...common}>
          <path d="M12 20.5s6-5.2 6-10.2a6 6 0 1 0-12 0c0 5 6 10.2 6 10.2Z" fill="currentColor" fillOpacity="0.12" />
          <circle cx="12" cy="10.2" r="2.1" />
        </svg>
      );
    case 'target':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity="0.08" />
          <circle cx="12" cy="12" r="4.6" />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'rocket':
      return (
        <svg {...common}>
          <path d="M14.5 4.5c2.8-.6 5-1 5-1s-.4 2.2-1 5c-.8 3.2-3.5 5.8-6.5 7.5l-4-4c1.7-3 4.3-5.7 6.5-7.5Z" fill="currentColor" fillOpacity="0.12" />
          <path d="M8 12 4.5 12.5 3.5 16l3.5-1M12 16l-.5 3.5 3.5-1 1-3.5" />
          <circle cx="14.5" cy="9.5" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'flame':
      return (
        <svg {...common}>
          <path d="M12.5 3.5c.8 3.2-1.8 4.8-1.8 7 0 1.4 1 2.4 2.2 2.4 1.4 0 2.3-1.2 2.3-2.9 2.2 1.6 3.3 3.7 3.3 6a6.5 6.5 0 1 1-13 0c0-3.3 2.1-6.5 7-12.5Z" fill="currentColor" fillOpacity="0.14" />
        </svg>
      );
    case 'bolt':
      return (
        <svg {...common}>
          <path d="M13 2.8 5.5 13h5.5l-1 8.2L18.5 11H13l0-8.2Z" fill="currentColor" fillOpacity="0.14" />
        </svg>
      );
    case 'robot':
      return (
        <svg {...common}>
          <path d="M12 3.5v2.5" />
          <rect x="4.5" y="6.5" width="15" height="11.5" rx="3" fill="currentColor" fillOpacity="0.1" />
          <circle cx="9.2" cy="11.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="14.8" cy="11.5" r="1.2" fill="currentColor" stroke="none" />
          <path d="M9.5 15h5M2.5 11.5v2M21.5 11.5v2" />
        </svg>
      );
    case 'ruler':
      return (
        <svg {...common}>
          <path d="M16.5 3.5 20.5 7.5 7.5 20.5 3.5 16.5 16.5 3.5Z" fill="currentColor" fillOpacity="0.1" />
          <path d="m13.5 6.5 2 2M10.5 9.5l2 2M7.5 12.5l2 2" />
        </svg>
      );
    case 'wrench':
      return (
        <svg {...common}>
          <path d="M14.7 6.3a4.5 4.5 0 0 0-5.8 5.8L4 17a2 2 0 1 0 2.8 2.8l4.9-4.9a4.5 4.5 0 0 0 5.8-5.8l-2.4 2.4-2.8-2.8 2.4-2.4Z" fill="currentColor" fillOpacity="0.1" />
        </svg>
      );
    case 'note':
      return (
        <svg {...common}>
          <path d="M5 4.5h10.5L19 8v11.5H5V4.5Z" fill="currentColor" fillOpacity="0.08" />
          <path d="M8.5 10.5h7M8.5 14h5" />
        </svg>
      );
    case 'clip':
      return (
        <svg {...common}>
          <path d="m18.5 10.5-7.8 7.8a4.2 4.2 0 1 1-6-6l8.5-8.5a2.8 2.8 0 0 1 4 4l-8.2 8.2a1.4 1.4 0 1 1-2-2l7.4-7.4" />
        </svg>
      );
    case 'warning':
      return (
        <svg {...common}>
          <path d="M12 3.8 21 19.5H3L12 3.8Z" fill="currentColor" fillOpacity="0.12" />
          <path d="M12 10v4.2" />
          <circle cx="12" cy="16.8" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'trash':
      return (
        <svg {...common}>
          <path d="M4.5 6.5h15M9.5 6.5V4.5h5v2" />
          <path d="M6.5 6.5 7.4 19.5h9.2l.9-13" fill="currentColor" fillOpacity="0.08" />
          <path d="M10 10.5v5.5M14 10.5v5.5" />
        </svg>
      );
    case 'video':
      return (
        <svg {...common}>
          <rect x="3.5" y="6.5" width="12.5" height="11" rx="2.5" fill="currentColor" fillOpacity="0.1" />
          <path d="m16 10.2 4.5-2.7v9l-4.5-2.7" />
        </svg>
      );
    case 'folder':
      return (
        <svg {...common}>
          <path d="M3.5 6.5A2 2 0 0 1 5.5 4.5h4l2 2.2h7a2 2 0 0 1 2 2v8.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-11Z" fill="currentColor" fillOpacity="0.1" />
        </svg>
      );
    case 'cat':
      return (
        <svg {...common}>
          <path d="M5 9.5 6.5 4.5 10 7h4l3.5-2.5L19 9.5v4.5a6.5 6.5 0 0 1-14 0V9.5Z" fill="currentColor" fillOpacity="0.12" />
          <circle cx="9.5" cy="12" r="1" fill="currentColor" stroke="none" />
          <circle cx="14.5" cy="12" r="1" fill="currentColor" stroke="none" />
          <path d="M11 14.8c.5.5 1.5.5 2 0" />
        </svg>
      );
    case 'eye':
      return (
        <svg {...common}>
          <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" fill="currentColor" fillOpacity="0.08" />
          <circle cx="12" cy="12" r="2.8" />
        </svg>
      );
    case 'flag':
      return (
        <svg {...common}>
          <path d="M5.5 4v16.5" />
          <path d="M5.5 4.5h12l-2.5 4 2.5 4h-12" fill="currentColor" fillOpacity="0.14" />
        </svg>
      );
    case 'monitor':
      return (
        <svg {...common}>
          <rect x="3.5" y="4.5" width="17" height="12" rx="2.2" fill="currentColor" fillOpacity="0.1" />
          <path d="M9 20h6M12 16.5V20" />
        </svg>
      );
    case 'sparkles':
      return (
        <svg {...common}>
          <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" fill="currentColor" fillOpacity="0.15" />
          <path d="M18.5 15.5v3M17 17h3" />
        </svg>
      );
    case 'check':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity="0.12" />
          <path d="m8.2 12.2 2.6 2.6 5-5.4" />
        </svg>
      );
    case 'star':
      return (
        <svg {...common}>
          <path d="m12 3.5 2.6 5.3 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8L12 3.5Z" fill="currentColor" fillOpacity="0.15" />
        </svg>
      );
    case 'heart':
      return (
        <svg {...common}>
          <path d="M12 19.5s-7.5-4.6-7.5-10a4.3 4.3 0 0 1 7.5-2.8A4.3 4.3 0 0 1 19.5 9.5c0 5.4-7.5 10-7.5 10Z" fill="currentColor" fillOpacity="0.16" />
        </svg>
      );
    case 'keypad':
      return (
        <svg {...common}>
          <rect x="4.5" y="3.5" width="15" height="17" rx="2.5" fill="currentColor" fillOpacity="0.08" />
          <circle cx="9" cy="8.5" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="12" cy="8.5" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="15" cy="8.5" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="9" cy="12" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="15" cy="12" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="12" cy="15.5" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'ban':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity="0.08" />
          <path d="m6.2 6.2 11.6 11.6" />
        </svg>
      );
  }
};
