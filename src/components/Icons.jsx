import React from 'react';

/**
 * Bespoke architectural heraldry marks for The Red Keep.
 * Kept disciplined and clean — hairline antique-bronze geometry.
 */
export function ThroneCrest({ size = 24, className = '', color = 'currentColor' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Stylized Iron Throne fan of blades */}
      <path d="M16 3V27" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M11 6L13.5 23" stroke={color} strokeWidth="1.2" strokeLinecap="round" opacity="0.85" />
      <path d="M21 6L18.5 23" stroke={color} strokeWidth="1.2" strokeLinecap="round" opacity="0.85" />
      <path d="M7 11L11.5 24" stroke={color} strokeWidth="1.1" strokeLinecap="round" opacity="0.7" />
      <path d="M25 11L20.5 24" stroke={color} strokeWidth="1.1" strokeLinecap="round" opacity="0.7" />
      {/* Seat & dais */}
      <path d="M9.5 19H22.5L21 24H11L9.5 19Z" stroke={color} strokeWidth="1.25" fill="rgba(196,69,61,0.16)" />
      <path d="M7.5 27H24.5" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M10.5 24.5H21.5" stroke={color} strokeWidth="1.1" strokeLinecap="round" opacity="0.6" />
      {/* Crown apex */}
      <circle cx="16" cy="3" r="1.2" fill="#c4453d" />
    </svg>
  );
}

export function WaxSealIcon({ size = 18, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 2.5C13.6 2.5 14.9 3.6 16.4 3.9C17.9 4.2 19.6 4.7 20.1 6.3C20.6 7.8 20.2 9.4 20.8 10.9C21.4 12.4 21.1 14.2 19.9 15.3C18.7 16.4 17.9 17.8 16.5 18.8C15.1 19.8 13.4 20.9 11.7 20.8C10 20.7 8.4 19.7 7 18.8C5.6 17.9 4.1 16.9 3.6 15.3C3.1 13.7 3.7 12.1 3.3 10.5C2.9 8.9 3.4 7.1 4.6 5.9C5.8 4.7 7.4 4.1 9 3.6C10.1 3.2 10.9 2.5 12 2.5Z"
        fill="#a3332c"
        stroke="#d8685c"
        strokeWidth="0.9"
      />
      <circle cx="12" cy="11.6" r="5.3" stroke="rgba(255,220,200,0.45)" strokeWidth="0.9" />
      <path d="M12 8.2V15M9.5 10.5L12 8.2L14.5 10.5" stroke="rgba(255,235,220,0.8)" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CompassRose({ size = 28, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="12" stroke="currentColor" strokeWidth="0.9" opacity="0.4" />
      <path d="M16 2L18.2 13.8L30 16L18.2 18.2L16 30L13.8 18.2L2 16L13.8 13.8L16 2Z" stroke="currentColor" strokeWidth="1" fill="rgba(200,155,90,0.08)" />
      <circle cx="16" cy="16" r="2" fill="currentColor" opacity="0.7" />
    </svg>
  );
}
