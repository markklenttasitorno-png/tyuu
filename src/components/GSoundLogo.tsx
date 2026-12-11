import React, { useId } from 'react';

interface EnCoreLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export const GSoundLogo: React.FC<EnCoreLogoProps> = ({
  className = '',
  size = 'md',
  showTagline = false,
}) => {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  const encColorId = `enc-grad-${uid}`;
  const starGlowId = `enc-starglow-${uid}`;

  const height = size === 'sm' ? 30 : size === 'lg' ? 52 : 38;
  const width = size === 'sm' ? 148 : size === 'lg' ? 262 : 192;

  return (
    <div className={`inline-flex flex-col items-start gap-1 select-none ${className}`}>
      <div className="flex items-center gap-2 relative">
        {/* Falling Snow Particles Loop across Logo */}
        <div aria-hidden="true" className="absolute inset-0 overflow-visible pointer-events-none z-20">
          <span className="encore-snowflake s1" />
          <span className="encore-snowflake s2" />
          <span className="encore-snowflake s3" />
          <span className="encore-snowflake s4" />
          <span className="encore-snowflake s5" />
        </div>

        <svg
          viewBox="0 0 295 72"
          width={width}
          height={height}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="overflow-visible block shrink-0 relative z-10"
          role="img"
          aria-label="coremu Music Player Logo"
        >
          <defs>
            {/* Elegant metallic silver-gold gradient matching user reference */}
            <linearGradient id={encColorId} x1="0" y1="0" x2="295" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="35%" stopColor="#FDE047" />
              <stop offset="70%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#A855F7" />
            </linearGradient>

            {/* Glowing radial aura for diamond star */}
            <radialGradient id={starGlowId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.95" />
              <stop offset="45%" stopColor="#818CF8" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* coremu typographic letters with wave animation */}
          <g className="encore-logo-group">
            {/* c (with snow cap on top curve) */}
            <g className="gsound-wave-letter" style={{ animationDelay: '0ms' }} transform="translate(4, 0)">
              <path
                d="M 38 20 C 33 16 26 15 20 15 C 11 15 5 22 5 36 C 5 50 11 57 20 57 C 26 57 33 56 38 52 L 35 46 C 30 49 25 50 20 50 C 15 50 12 45 12 36 C 12 27 15 22 20 22 C 25 22 30 23 35 26 Z"
                fill={`url(#${encColorId})`}
              />
              {/* Stacked Hard Snow Cap on top of c */}
              <path
                d="M 16 15 C 21 13, 29 13, 36 17 C 30 15, 23 14, 16 15 Z"
                fill="#FFFFFF"
                opacity="0.94"
                stroke="#E2E8F0"
                strokeWidth="0.4"
              />
            </g>

            {/* o - Diamond Star with Long Tail Shining Effect Loop */}
            <g className="gsound-wave-letter" style={{ animationDelay: '90ms' }} transform="translate(44, 0)">
              {/* Long Tail Shining Effect Streak */}
              <g className="encore-tail-ray">
                <path
                  d="M -40 36 L 24 36 C 24 36 10 33 -10 33 Z"
                  fill="url(#starGlowId)"
                  opacity="0.85"
                />
                <path
                  d="M -60 36 L 24 36 L -60 39 Z"
                  fill="#38BDF8"
                  opacity="0.5"
                />
              </g>

              {/* Glowing Aura Behind Diamond Star */}
              <circle cx="24" cy="36" r="18" fill={`url(#${starGlowId})`} className="encore-star-aura" />

              {/* Diamond Star Shape */}
              <g className="encore-diamond-star" transform="translate(24, 36)">
                <path
                  d="M 0 -17 C 1 -5, 5 -1, 17 0 C 5 1, 1 5, 0 17 C -1 5, -5 1, -17 0 C -5 -1, -1 -5, 0 -17 Z"
                  fill="#FFFFFF"
                  stroke="#38BDF8"
                  strokeWidth="1.2"
                />
                <path
                  d="M 0 -8 C 0.5 -2, 2 -0.5, 8 0 C 2 0.5, 0.5 2, 0 8 C -0.5 2, -2 0.5, -8 0 C -2 -0.5, -0.5 -2, 0 -8 Z"
                  fill="#E0F2FE"
                />
                <circle cx="-11" cy="-11" r="1.5" fill="#FFFFFF" className="encore-sparkle-dot-1" />
                <circle cx="12" cy="11" r="1.2" fill="#38BDF8" className="encore-sparkle-dot-2" />
              </g>
            </g>

            {/* r */}
            <g className="gsound-wave-letter" style={{ animationDelay: '180ms' }} transform="translate(98, 0)">
              <path
                d="M 12 23 L 19 23 L 19 28 C 21 21 26 16 33 16 L 33 23 C 27 23 23 26 23 33 L 23 56 L 16 56 L 16 23 Z"
                fill={`url(#${encColorId})`}
              />
              <path
                d="M 16 23 C 20 20, 27 20, 32 23 C 28 21, 21 21, 16 23 Z"
                fill="#FFFFFF"
                opacity="0.94"
                stroke="#E2E8F0"
                strokeWidth="0.4"
              />
            </g>

            {/* e */}
            <g className="gsound-wave-letter" style={{ animationDelay: '270ms' }} transform="translate(136, 0)">
              <path
                d="M 35 43 L 13 43 C 13 50 17 54 24 54 C 29 54 33 51 36 47 L 41 51 C 37 57 31 61 23 61 C 11 61 5 51 5 36 C 5 21 12 15 23 15 C 33 15 39 23 39 37 L 39 43 Z M 13 38 L 32 38 C 32 28 29 22 23 22 C 16 22 13 28 13 38 Z"
                fill={`url(#${encColorId})`}
              />
              <path
                d="M 14 15 C 20 13, 29 13, 36 17 C 30 15, 21 14, 14 15 Z"
                fill="#FFFFFF"
                opacity="0.94"
                stroke="#E2E8F0"
                strokeWidth="0.4"
              />
            </g>

            {/* m */}
            <g className="gsound-wave-letter" style={{ animationDelay: '360ms' }} transform="translate(180, 0)">
              <path
                d="M 12 23 L 19 23 L 19 27 C 21 20 26 16 31 16 C 36 16 40 19 41 25 C 43 20 48 16 53 16 C 59 16 63 20 63 28 L 63 56 L 56 56 L 56 30 C 56 25 53 23 49 23 C 45 23 42 26 42 31 L 42 56 L 35 56 L 35 30 C 35 25 32 23 28 23 C 24 23 21 26 21 31 L 21 56 L 12 56 Z"
                fill={`url(#${encColorId})`}
              />
              {/* Stacked Hard Snow Cap on top of m arches */}
              <path
                d="M 17 23 C 21 20, 29 20, 36 23 C 41 20, 49 20, 58 23 C 51 21, 44 21, 38 23 C 33 21, 23 21, 17 23 Z"
                fill="#FFFFFF"
                opacity="0.94"
                stroke="#E2E8F0"
                strokeWidth="0.4"
              />
            </g>

            {/* u */}
            <g className="gsound-wave-letter" style={{ animationDelay: '450ms' }} transform="translate(244, 0)">
              <path
                d="M 12 23 L 19 23 L 19 42 C 19 47 22 50 26 50 C 31 50 34 46 34 40 L 34 23 L 41 23 L 41 56 L 34 56 L 34 51 C 32 55 27 57 23 57 C 15 57 12 51 12 42 Z"
                fill={`url(#${encColorId})`}
              />
              {/* Stacked Hard Snow Cap on top of u arms */}
              <path
                d="M 11 23 C 14 20, 18 20, 20 23 Z M 33 23 C 36 20, 40 20, 42 23 Z"
                fill="#FFFFFF"
                opacity="0.94"
                stroke="#E2E8F0"
                strokeWidth="0.4"
              />
            </g>
          </g>
        </svg>
      </div>

      {showTagline && (
        <span className="text-[10px] font-bold tracking-widest uppercase text-sky-400 bg-sky-500/15 border border-sky-500/25 px-2 py-0.5 rounded-full">
          Hi-Fi Edition
        </span>
      )}
    </div>
  );
};
