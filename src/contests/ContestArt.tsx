import React from 'react';
import type { ContestVisualKind } from '../shared/contestApi';

/** Crisp golden trophy matching the reference Contest hero. */
export const TrophyIllustration: React.FC = () => (
  <svg width="86" height="86" viewBox="0 0 96 96" fill="none" aria-hidden="true" className="ct-trophy-svg">
    <defs>
      <linearGradient id="lf-cup" x1="28" y1="12" x2="68" y2="62" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffe28a" />
        <stop offset="48%" stopColor="#f5b43c" />
        <stop offset="100%" stopColor="#d98218" />
      </linearGradient>
      <linearGradient id="lf-cup-shine" x1="34" y1="16" x2="52" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#fff8d6" stopOpacity="0.9" />
        <stop offset="100%" stopColor="#fff8d6" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="lf-base" x1="30" y1="74" x2="66" y2="86" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#f7c85c" />
        <stop offset="100%" stopColor="#c97413" />
      </linearGradient>
    </defs>
    {/* Ground shadow */}
    <ellipse cx="48" cy="86" rx="22" ry="4" fill="#d98218" fillOpacity="0.18" />
    {/* Handles */}
    <path
      d="M27 22H18C18 37 24 44 33 45"
      stroke="#e69f28"
      strokeWidth="6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M69 22H78C78 37 72 44 63 45"
      stroke="#e69f28"
      strokeWidth="6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Cup body */}
    <path
      d="M26 14H70V34C70 48.5 60 58 48 58C36 58 26 48.5 26 34V14Z"
      fill="url(#lf-cup)"
      stroke="#c87b16"
      strokeWidth="1.5"
    />
    <path d="M32 16H44V34C44 45 42 52 38 54C33 49 31 41 31 33L32 16Z" fill="url(#lf-cup-shine)" />
    {/* Emblem ring */}
    <circle cx="48" cy="34" r="10.5" fill="#fff7db" fillOpacity="0.28" stroke="#fff3be" strokeWidth="1.5" />
    <path
      d="M44 34.5L47 37.5L53 31"
      stroke="#fffdf0"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Rim */}
    <rect x="23" y="11" width="50" height="6" rx="3" fill="#ffdf7d" stroke="#c87b16" strokeWidth="1.2" />
    {/* Stem */}
    <rect x="42.5" y="57" width="11" height="14" rx="2" fill="url(#lf-cup)" />
    <ellipse cx="48" cy="70" rx="10" ry="3" fill="#e59a22" />
    {/* Pedestal */}
    <path d="M32 76C32 73.2 34.2 71 37 71H59C61.8 71 64 73.2 64 76V82H32V76Z" fill="url(#lf-base)" />
    <rect x="28" y="80" width="40" height="5" rx="2.5" fill="#c97413" />
  </svg>
);

/** Artistic dark banner SVG for the two featured upcoming contest cards. */
export const FeaturedBannerArt: React.FC<{ variant: ContestVisualKind }> = ({ variant }) => {
  if (variant === 'warm') {
    return (
      <svg viewBox="0 0 460 190" preserveAspectRatio="xMidYMid slice" className="ct-banner-svg" aria-hidden="true">
        <defs>
          <radialGradient id="ct-warm-bg" cx="50%" cy="55%" r="70%">
            <stop offset="0%" stopColor="#3d1810" />
            <stop offset="60%" stopColor="#1b0907" />
            <stop offset="100%" stopColor="#090404" />
          </radialGradient>
          <radialGradient id="ct-warm-orb" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffb703" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#ffb703" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="460" height="190" fill="url(#ct-warm-bg)" />
        {/* Subtle perspective grid */}
        <g stroke="#ff9f43" strokeOpacity="0.1" strokeWidth="1">
          {Array.from({ length: 12 }).map((_, i) => (
            <line key={`v-${i}`} x1={i * 42} y1="0" x2={i * 42} y2="190" />
          ))}
          {Array.from({ length: 6 }).map((_, i) => (
            <line key={`h-${i}`} x1="0" y1={i * 34} x2="460" y2={i * 34} />
          ))}
        </g>
        <circle cx="230" cy="98" r="96" fill="url(#ct-warm-orb)" />
        {/* Geometric rising bars echoing competitive programming rankings */}
        <g>
          <rect x="150" y="106" width="32" height="58" rx="6" fill="#ff9f1c" fillOpacity="0.28" stroke="#ffbf69" strokeOpacity="0.55" />
          <rect x="192" y="72" width="34" height="92" rx="6" fill="#f59e0b" fillOpacity="0.5" stroke="#fde68a" strokeOpacity="0.7" />
          <rect x="236" y="48" width="36" height="116" rx="6" fill="#fbbf24" fillOpacity="0.75" stroke="#fef3c7" strokeOpacity="0.85" />
          <rect x="282" y="88" width="32" height="76" rx="6" fill="#f97316" fillOpacity="0.38" stroke="#fdba74" strokeOpacity="0.55" />
        </g>
        {/* Soft sparkles */}
        <circle cx="96" cy="54" r="2.2" fill="#fde68a" />
        <circle cx="128" cy="128" r="1.6" fill="#fdba74" />
        <circle cx="348" cy="48" r="2.4" fill="#fde68a" />
        <circle cx="386" cy="108" r="1.8" fill="#fbbf24" />
        <circle cx="64" cy="104" r="1.5" fill="#fff7ed" fillOpacity="0.7" />
        <path d="M254 26 L256.5 32.5 L263 35 L256.5 37.5 L254 44 L251.5 37.5 L245 35 L251.5 32.5 Z" fill="#fef08a" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 460 190" preserveAspectRatio="xMidYMid slice" className="ct-banner-svg" aria-hidden="true">
      <defs>
        <linearGradient id="ct-cool-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#090826" />
          <stop offset="55%" stopColor="#1b1457" />
          <stop offset="100%" stopColor="#312e81" />
        </linearGradient>
        <radialGradient id="ct-cool-orb" cx="50%" cy="46%" r="50%">
          <stop offset="0%" stopColor="#818cf8" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#4f46e5" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="460" height="190" fill="url(#ct-cool-bg)" />
      {/* Horizon snow / wave */}
      <path d="M0 156 Q115 138 230 154 T460 148 V190 H0 Z" fill="#e0e7ff" fillOpacity="0.12" />
      <circle cx="230" cy="88" r="95" fill="url(#ct-cool-orb)" />
      {/* Glowing isometric cube pair */}
      <g transform="translate(182 58)">
        <polygon points="48,0 88,22 48,44 8,22" fill="#a5b4fc" fillOpacity="0.82" />
        <polygon points="8,22 48,44 48,88 8,66" fill="#6366f1" fillOpacity="0.85" />
        <polygon points="88,22 48,44 48,88 88,66" fill="#4338ca" fillOpacity="0.9" />
      </g>
      <g transform="translate(132 92) scale(0.56)">
        <polygon points="48,0 88,22 48,44 8,22" fill="#c4b5fd" fillOpacity="0.82" />
        <polygon points="8,22 48,44 48,88 8,66" fill="#8b5cf6" fillOpacity="0.82" />
        <polygon points="88,22 48,44 48,88 88,66" fill="#5b21b6" fillOpacity="0.88" />
      </g>
      <g transform="translate(278 96) scale(0.52)">
        <polygon points="48,0 88,22 48,44 8,22" fill="#93c5fd" fillOpacity="0.85" />
        <polygon points="8,22 48,44 48,88 8,66" fill="#3b82f6" fillOpacity="0.82" />
        <polygon points="88,22 48,44 48,88 88,66" fill="#1d4ed8" fillOpacity="0.88" />
      </g>
      {/* Stars */}
      <circle cx="72" cy="40" r="2" fill="#e0e7ff" />
      <circle cx="118" cy="76" r="1.4" fill="#c7d2fe" />
      <circle cx="352" cy="36" r="2.2" fill="#e0e7ff" />
      <circle cx="394" cy="78" r="1.6" fill="#a5b4fc" />
      <circle cx="48" cy="116" r="1.5" fill="#e0e7ff" fillOpacity="0.6" />
      <circle cx="318" cy="54" r="1.5" fill="#f5d0fe" />
    </svg>
  );
};

/** Small rounded thumbnail for Past Contests / My Contests rows (amber rings vs violet cubes). */
export const ContestThumbArt: React.FC<{ variant: ContestVisualKind }> = ({ variant }) => {
  if (variant === 'warm') {
    return (
      <svg viewBox="0 0 88 52" className="ct-thumb-svg" aria-hidden="true">
        <defs>
          <linearGradient id="ct-tw-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="55%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>
        </defs>
        <rect width="88" height="52" rx="10" fill="url(#ct-tw-bg)" />
        <circle cx="20" cy="48" r="34" fill="#fb923c" fillOpacity="0.35" />
        <circle cx="22" cy="52" r="22" fill="#fde047" fillOpacity="0.3" />
        <g transform="translate(50 11)">
          <polygon points="14,0 28,8 14,16 0,8" fill="#fef3c7" fillOpacity="0.95" />
          <polygon points="0,8 14,16 14,31 0,23" fill="#fbbf24" />
          <polygon points="28,8 14,16 14,31 28,23" fill="#b45309" />
        </g>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 88 52" className="ct-thumb-svg" aria-hidden="true">
      <defs>
        <linearGradient id="ct-tc-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1e1b4b" />
          <stop offset="58%" stopColor="#4338ca" />
          <stop offset="100%" stopColor="#7e22ce" />
        </linearGradient>
      </defs>
      <rect width="88" height="52" rx="10" fill="url(#ct-tc-bg)" />
      <circle cx="68" cy="12" r="28" fill="#818cf8" fillOpacity="0.24" />
      <g transform="translate(18 17)">
        <polygon points="12,0 24,7 12,14 0,7" fill="#c4b5fd" fillOpacity="0.95" />
        <polygon points="0,7 12,14 12,26 0,19" fill="#6366f1" />
        <polygon points="24,7 12,14 12,26 24,19" fill="#312e81" />
      </g>
      <g transform="translate(46 11)">
        <polygon points="13,0 26,7.5 13,15 0,7.5" fill="#93c5fd" fillOpacity="0.95" />
        <polygon points="0,7.5 13,15 13,29 0,21.5" fill="#3b82f6" />
        <polygon points="26,7.5 13,15 13,29 26,21.5" fill="#1e3a8a" />
      </g>
    </svg>
  );
};
