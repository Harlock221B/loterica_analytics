'use client';

import type { LotteryType } from '@/lib/types';

interface BrandLogoProps {
  lottery: LotteryType;
  specialMode?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({
  lottery,
  specialMode = false,
  size = 'md',
}: BrandLogoProps) {
  const isVirada = lottery === 'megasena' && specialMode;
  const gradId = `brand-grad-${lottery}-${isVirada ? 'virada' : 'std'}`;

  const [fromColor, toColor, centerAccent] =
    lottery === 'maismilionaria'
      ? ['#0284c7', '#0369a1', '#0284c7']
      : lottery === 'lotofacil'
      ? ['#9333ea', '#7e22ce', '#9333ea']
      : lottery === 'quina'
      ? ['#4f46e5', '#1d4ed8', '#4f46e5']
      : isVirada
      ? ['#f59e0b', '#059669', '#b45309']
      : ['#059669', '#0d9488', '#059669'];

  const sizeClass =
    size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';

  return (
    <div
      className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-xl shadow-md`}
      aria-label="MegaBolão Analytics"
    >
      <svg viewBox="0 0 64 64" className="h-full w-full" role="img" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={fromColor} />
            <stop offset="100%" stopColor={toColor} />
          </linearGradient>
          <linearGradient id={`${gradId}-gold`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="64" height="64" rx="16" fill={`url(#${gradId})`} />
        <rect
          x="1.5"
          y="1.5"
          width="61"
          height="61"
          rx="14.5"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.22"
          strokeWidth="2"
        />
        <rect x="12" y="40" width="7" height="14" rx="2.5" fill="#ffffff" fillOpacity="0.28" />
        <rect x="22.5" y="32" width="7" height="22" rx="2.5" fill="#ffffff" fillOpacity="0.4" />
        <rect x="33" y="36" width="7" height="18" rx="2.5" fill="#ffffff" fillOpacity="0.32" />
        <rect x="43.5" y="25" width="7" height="29" rx="2.5" fill="#fde047" fillOpacity="0.5" />
        <g transform="translate(32, 24)">
          <circle cx="-6" cy="-5" r="5.5" fill={`url(#${gradId}-gold)`} />
          <circle cx="6" cy="-5" r="5.5" fill={`url(#${gradId}-gold)`} />
          <circle cx="-6" cy="6" r="5.5" fill={`url(#${gradId}-gold)`} />
          <circle cx="6" cy="6" r="5.5" fill={`url(#${gradId}-gold)`} />
          <circle cx="0" cy="0.5" r="5.5" fill="#fef08a" />
          <circle cx="0" cy="0.5" r="2.2" fill={centerAccent} />
        </g>
      </svg>
    </div>
  );
}
