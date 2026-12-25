import React, { useId, useState } from 'react';

interface B2LogoProps {
  variant?: 'light' | 'emerald';
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Interactive architectural 3-tower B2 emblem with depth-layered,
 * continuously rotating orbital rings in the platform's emerald palette.
 */
export function B2Logo({ variant = 'light', size = 'md' }: B2LogoProps) {
  const uid = useId().replace(/:/g, '');
  const [boosted, setBoosted] = useState(false);

  const dims =
    size === 'lg'
      ? { w: 72, h: 52, text: 'text-2xl' }
      : size === 'sm'
      ? { w: 46, h: 34, text: 'text-lg' }
      : { w: 54, h: 40, text: 'text-xl' };

  const isLight = variant === 'light';

  // Palette strictly aligned to B2 emerald system
  const strokeColor = isLight ? '#ffffff' : '#093529';
  const faceLightStart = isLight ? '#ffffff' : '#f2fbf7';
  const faceLightEnd = isLight ? '#c8f3e1' : '#cbead9';
  const faceDarkStart = isLight ? '#0a5e46' : '#118A68';
  const faceDarkEnd = isLight ? '#063326' : '#083a2c';
  const slitFill = isLight ? '#073c2d' : '#093529';
  const textColor = isLight ? 'text-white' : 'text-[#0c6f53]';

  const orbitHighlight = isLight ? '#ffffff' : '#10b981';
  const orbitMid = isLight ? '#6ee7b7' : '#0c6f53';
  const orbitDeep = isLight ? '#063c2d' : '#073628';
  const nodeFill = isLight ? '#ffffff' : '#00a86b';

  // Tilted 3D elliptical orbit path wrapping around the three towers
  const backOrbitClipId = `b2-back-clip-${uid}`;
  const frontOrbitClipId = `b2-front-clip-${uid}`;
  const gradLightId = `b2-fl-${uid}`;
  const gradDarkId = `b2-fd-${uid}`;
  const gradRingId = `b2-rg-${uid}`;
  const gradSheenId = `b2-sh-${uid}`;
  const orbitPathId = `b2-op-${uid}`;

  // Clicking/tapping gives the rings a tactile burst spin
  const handlePulse = () => {
    setBoosted(true);
    window.setTimeout(() => setBoosted(false), 1100);
  };

  return (
    <span
      onClick={handlePulse}
      className={`b2-logo-interactive inline-flex items-center gap-1.5 select-none whitespace-nowrap shrink-0 cursor-pointer ${
        boosted ? 'scale-[1.04]' : ''
      } transition-transform duration-300`}
    >
      <svg
        width={dims.w}
        height={dims.h}
        viewBox="0 0 120 88"
        fill="none"
        aria-hidden="true"
        className="shrink-0 overflow-visible"
      >
        <defs>
          <linearGradient id={gradLightId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={faceLightStart} />
            <stop offset="100%" stopColor={faceLightEnd} />
          </linearGradient>

          <linearGradient id={gradDarkId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={faceDarkStart} />
            <stop offset="100%" stopColor={faceDarkEnd} />
          </linearGradient>

          <linearGradient id={gradRingId} x1="0%" y1="20%" x2="100%" y2="80%">
            <stop offset="0%" stopColor={orbitDeep} />
            <stop offset="28%" stopColor={orbitHighlight} />
            <stop offset="56%" stopColor={orbitMid} />
            <stop offset="82%" stopColor={orbitHighlight} />
            <stop offset="100%" stopColor={orbitDeep} />
          </linearGradient>

          <linearGradient id={gradSheenId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={orbitMid} stopOpacity="0.2" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="100%" stopColor={orbitMid} stopOpacity="0.2" />
          </linearGradient>

          {/* Back half sits behind the towers; front half sweeps across bottom in front */}
          <clipPath id={backOrbitClipId}>
            <rect x="-10" y="-10" width="140" height="58" />
          </clipPath>
          <clipPath id={frontOrbitClipId}>
            <path d="M-10,48 L130,36 L130,98 L-10,98 Z" />
          </clipPath>

          {/* Smooth tilted ellipse path used by orbiting light node */}
          <path
            id={orbitPathId}
            d="M 8 60 A 53 19 -12 1 0 112 38 A 53 19 -12 1 0 8 60 Z"
          />
        </defs>

        {/* LAYER 1: Back Orbital Rings (pass behind towers) */}
        <g clipPath={`url(#${backOrbitClipId})`}>
          <ellipse
            cx="60"
            cy="49"
            rx="53"
            ry="19"
            transform="rotate(-12 60 49)"
            stroke={`url(#${gradRingId})`}
            strokeWidth="4.4"
            opacity="0.88"
          />
          <ellipse
            cx="60"
            cy="49"
            rx="53"
            ry="19"
            transform="rotate(-12 60 49)"
            stroke={orbitHighlight}
            strokeWidth="2.1"
            strokeDasharray="48 92"
            strokeLinecap="round"
            className="b2-orbit-ring"
            style={boosted ? { animationDuration: '1.2s' } : undefined}
          />
          <ellipse
            cx="60"
            cy="49"
            rx="46"
            ry="15.5"
            transform="rotate(-12 60 49)"
            stroke={orbitMid}
            strokeWidth="1.2"
            strokeDasharray="24 56"
            strokeLinecap="round"
            opacity="0.65"
            className="b2-orbit-ring-rev"
            style={boosted ? { animationDuration: '1.6s' } : undefined}
          />
        </g>

        {/* LAYER 2: Three Isometric Architectural Towers */}
        <g className="b2-logo-towers">
          {/* Left Tower */}
          <polygon
            points="25,40 42,32 42,67 25,67"
            fill={`url(#${gradLightId})`}
            stroke={strokeColor}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <polygon
            points="42,32 50,35 50,65 42,67"
            fill={`url(#${gradDarkId})`}
            stroke={strokeColor}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Left tower recessed vertical windows */}
          <path d="M29,43 L38,39 L38,41.5 L29,45.5 Z" fill={slitFill} />
          <rect x="29" y="45" width="2.4" height="20" fill={slitFill} />
          <rect x="33.2" y="43" width="2.4" height="22" fill={slitFill} />
          <rect x="37.2" y="41" width="1.9" height="24" fill={slitFill} opacity="0.85" />

          {/* Right Tower */}
          <polygon
            points="75,32 82,29 82,61 75,64"
            fill={`url(#${gradLightId})`}
            stroke={strokeColor}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <polygon
            points="82,29 97,36 97,59 82,61"
            fill={`url(#${gradDarkId})`}
            stroke={strokeColor}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Right tower vertical window slits */}
          <rect x="85.5" y="36" width="2.2" height="21" fill={faceLightStart} opacity="0.92" />
          <rect x="89.5" y="38" width="2.2" height="19" fill={faceLightStart} opacity="0.92" />
          <rect x="93.3" y="40" width="1.9" height="17" fill={faceLightStart} opacity="0.85" />

          {/* Center Flagship Tower */}
          <polygon
            points="45,17 62,8 62,67 45,67"
            fill={`url(#${gradLightId})`}
            stroke={strokeColor}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <polygon
            points="62,8 78,16 78,63 62,67"
            fill={`url(#${gradDarkId})`}
            stroke={strokeColor}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Diagonal architectural light facet on center tower */}
          <polygon
            points="45,35 62,48 62,66 45,66"
            fill={orbitMid}
            opacity={isLight ? '0.22' : '0.16'}
          />
          {/* Center left recessed corner band */}
          <path d="M47,26 L56,21 L56,25 L47,30 Z" fill={slitFill} />
          <rect x="52.5" y="23" width="3.5" height="42" fill={slitFill} />
          {/* Center right vertical skyscraper slits */}
          <rect x="65" y="15" width="2.5" height="48" fill={faceLightStart} opacity="0.94" />
          <rect x="69.6" y="17.5" width="2.5" height="45" fill={faceLightStart} opacity="0.94" />
          <rect x="74" y="20" width="2.1" height="42" fill={faceLightStart} opacity="0.88" />
        </g>

        {/* LAYER 3: Front Sweeping Orbital Ribbon (wraps across front of towers) */}
        <g clipPath={`url(#${frontOrbitClipId})`}>
          {/* Base metallic shadow rim */}
          <ellipse
            cx="60"
            cy="50.5"
            rx="53.5"
            ry="20"
            transform="rotate(-12 60 49)"
            stroke={orbitDeep}
            strokeWidth="7.4"
            opacity="0.88"
          />
          {/* Main sweeping emerald/white orbital ribbon */}
          <ellipse
            cx="60"
            cy="49"
            rx="53"
            ry="19"
            transform="rotate(-12 60 49)"
            stroke={`url(#${gradRingId})`}
            strokeWidth="5.2"
          />
          {/* Bright traveling specular flow ring */}
          <ellipse
            cx="60"
            cy="49"
            rx="53"
            ry="19"
            transform="rotate(-12 60 49)"
            stroke={`url(#${gradSheenId})`}
            strokeWidth="2.8"
            strokeDasharray="56 84"
            strokeLinecap="round"
            className="b2-orbit-ring"
            style={boosted ? { animationDuration: '1.2s' } : undefined}
          />
          {/* Secondary inner counter-rotating ring */}
          <ellipse
            cx="60"
            cy="49"
            rx="46"
            ry="15.5"
            transform="rotate(-12 60 49)"
            stroke={orbitHighlight}
            strokeWidth="1.4"
            strokeDasharray="28 52"
            strokeLinecap="round"
            opacity="0.72"
            className="b2-orbit-ring-rev"
            style={boosted ? { animationDuration: '1.6s' } : undefined}
          />
        </g>

        {/* Orbiting Luminous Pearl traveling smoothly along the 3D ellipse */}
        <circle r="3.4" fill={nodeFill} opacity="0.95">
          <animateMotion
            dur={boosted ? '1.6s' : '5.5s'}
            repeatCount="indefinite"
            rotate="auto"
          >
            <mpath href={`#${orbitPathId}`} />
          </animateMotion>
        </circle>
        <circle r="6" fill={orbitHighlight} opacity="0.28">
          <animateMotion
            dur={boosted ? '1.6s' : '5.5s'}
            repeatCount="indefinite"
            rotate="auto"
          >
            <mpath href={`#${orbitPathId}`} />
          </animateMotion>
        </circle>
      </svg>

      <span className={`font-display font-bold tracking-tight ${dims.text} ${textColor}`}>
        B2
      </span>
    </span>
  );
}
