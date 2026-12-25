import React from 'react';
import { Box, Lock } from 'lucide-react';
import { GOVERNORATE_MAP, type GovernorateCode } from '../types/b2';

interface GovernorateMapCardProps {
  governorate: GovernorateCode;
  onOpen3D: () => void;
}

/** Approximate normalized pin coordinates inside the stylized Iraq map viewBox (220x180). */
const PIN_COORDS: Record<GovernorateCode, { x: number; y: number }> = {
  duhok: { x: 86, y: 26 },
  ninawa: { x: 70, y: 44 },
  erbil: { x: 108, y: 42 },
  sulaymaniyah: { x: 132, y: 58 },
  kirkuk: { x: 102, y: 64 },
  baghdad: { x: 108, y: 98 },
  karbala: { x: 96, y: 114 },
  najaf: { x: 94, y: 128 },
  basra: { x: 158, y: 152 },
};

/**
 * Clean stylized architectural mini-map showing the office's permanently locked
 * Iraqi governorate, echoing the reference sidebar card with zero external map API keys.
 */
export function GovernorateMapCard({ governorate, onOpen3D }: GovernorateMapCardProps) {
  const gov = GOVERNORATE_MAP[governorate];
  const pin = PIN_COORDS[governorate];

  return (
    <div className="b2-card rounded-2xl overflow-hidden">
      <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#10201b]">نطاق المحافظة المثبتة</span>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#118A68]">
          <Lock className="w-3 h-3" />
          {gov.nameAr}
        </span>
      </div>

      {/* Stylized light architectural map canvas */}
      <div className="relative mx-3 rounded-xl overflow-hidden border border-[#e3e9e7] bg-[#eef3f1]">
        <svg
          viewBox="0 0 220 176"
          className="w-full h-40 block"
          role="img"
          aria-label={`خريطة نطاق محافظة ${gov.nameAr}`}
        >
          {/* Subtle city street / grid background */}
          <defs>
            <pattern id="b2-map-grid" width="22" height="22" patternUnits="userSpaceOnUse">
              <path
                d="M 22 0 L 0 0 0 22"
                fill="none"
                stroke="#dce5e1"
                strokeWidth="0.9"
              />
            </pattern>
          </defs>
          <rect width="220" height="176" fill="#f3f6f4" />
          <rect width="220" height="176" fill="url(#b2-map-grid)" />

          {/* Stylized silhouette of Iraq */}
          <path
            d="M 74 16 L 106 14 L 128 36 L 146 54 L 144 82 L 166 118 L 176 148 L 154 164 L 116 154 L 74 140 L 42 108 L 46 66 L 62 34 Z"
            fill="#e4eee9"
            stroke="#c5d8cf"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Tigris & Euphrates subtle paths */}
          <path
            d="M 72 20 Q 86 58 106 96 T 156 156"
            fill="none"
            stroke="#9ec5b7"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.7"
          />
          <path
            d="M 50 56 Q 74 90 100 124 T 152 152"
            fill="none"
            stroke="#9ec5b7"
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity="0.6"
          />

          {/* Subtle locked radius ring */}
          <circle
            cx={pin.x}
            cy={pin.y}
            r="22"
            fill="#118A68"
            fillOpacity="0.11"
            stroke="#118A68"
            strokeOpacity="0.32"
            strokeDasharray="3 3"
          />

          {/* Secondary subtle pins for other regions */}
          {Object.entries(PIN_COORDS).map(([code, pt]) =>
            code === governorate ? null : (
              <circle
                key={code}
                cx={pt.x}
                cy={pt.y}
                r="2.4"
                fill="#9ab0a7"
              />
            )
          )}

          {/* Active Emerald Location Pin */}
          <g transform={`translate(${pin.x}, ${pin.y})`}>
            <path
              d="M 0 -18 C -7 -18 -11 -13 -11 -7.5 C -11 -1 0 9 0 9 C 0 9 11 -1 11 -7.5 C 11 -13 7 -18 0 -18 Z"
              fill="#118A68"
              stroke="#ffffff"
              strokeWidth="1.6"
            />
            <circle cx="0" cy="-8" r="3.6" fill="#ffffff" />
          </g>
        </svg>
      </div>

      <div className="p-3">
        <button
          type="button"
          onClick={onOpen3D}
          className="w-full h-10 rounded-xl bg-[#e8f5f0] hover:bg-[#d8efe6] text-[#0c6f53] text-xs font-bold transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Box className="w-4 h-4" />
          <span>عرض المخطط ثلاثي الأبعاد</span>
        </button>
      </div>
    </div>
  );
}
