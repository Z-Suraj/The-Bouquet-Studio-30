import React from 'react';

interface GiftUnboxingFallbackProps {
  className?: string;
}

/**
 * Refined static illustration fallback for reduced-motion preferences,
 * non-WebGL browsers, and instant Suspense hydration before Three.js mounts.
 */
export const GiftUnboxingFallback: React.FC<GiftUnboxingFallbackProps> = ({
  className = '',
}) => {
  return (
    <div
      data-testid="gift-unboxing-fallback"
      className={`relative flex items-center justify-center ${className}`}
    >
      {/* Soft sunlit blush studio halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-6 rounded-full bg-radial from-[#F8C8DC]/55 via-[#FCE4EC]/25 to-transparent blur-2xl"
      />

      <svg
        viewBox="0 0 460 440"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Handcrafted pearl-white luxury keepsake gift box opened with blush satin ribbon and blooming pink and white roses"
        className="relative z-10 h-auto w-full max-w-[440px] drop-shadow-[0_28px_48px_rgba(81,45,59,0.16)]"
      >
        <defs>
          <radialGradient id="boxGroundShadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#512D3B" stopOpacity="0.28" />
            <stop offset="60%" stopColor="#512D3B" stopOpacity="0.09" />
            <stop offset="100%" stopColor="#512D3B" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="pearlBoxFront" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#FFF6F9" />
            <stop offset="100%" stopColor="#F5E5EC" />
          </linearGradient>
          <linearGradient id="pearlBoxInside" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FCE4EC" />
            <stop offset="100%" stopColor="#F3C8D7" />
          </linearGradient>
          <linearGradient id="blushSatin" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F9CEDF" />
            <stop offset="50%" stopColor="#EA95B6" />
            <stop offset="100%" stopColor="#D16C94" />
          </linearGradient>
          <linearGradient id="goldTrim" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#C8A032" />
            <stop offset="50%" stopColor="#F4DC8B" />
            <stop offset="100%" stopColor="#B88E28" />
          </linearGradient>
        </defs>

        {/* Studio ground contact shadow */}
        <ellipse cx="230" cy="390" rx="148" ry="26" fill="url(#boxGroundShadow)" />

        {/* Slightly lifted & tilted pearl lid behind the open blooms */}
        <g transform="translate(230 120) rotate(-14)">
          <rect
            x="-112"
            y="-28"
            width="224"
            height="42"
            rx="14"
            fill="url(#pearlBoxFront)"
            stroke="#E7CBD6"
            strokeWidth="1.5"
          />
          <rect x="-104" y="-22" width="208" height="4" rx="2" fill="url(#goldTrim)" opacity="0.8" />
          {/* Untied ribbon band draped across lifted lid */}
          <rect x="-18" y="-28" width="36" height="42" fill="url(#blushSatin)" opacity="0.92" />
        </g>

        {/* Emerging sage leaves */}
        <g>
          <path d="M148 205C122 178 122 146 154 140C170 156 172 186 148 205Z" fill="#7D9B7E" />
          <path d="M312 204C338 178 338 144 306 138C290 156 288 184 312 204Z" fill="#6F8E72" />
          <path d="M180 180C156 144 166 112 198 112C208 134 202 162 180 180Z" fill="#8EAD8F" />
          <path d="M282 180C306 144 296 112 264 112C254 134 260 162 282 180Z" fill="#82A083" />
        </g>

        {/* Pleated silk tissue liner emerging from box */}
        <path
          d="M128 214C144 176 178 168 198 188C216 164 246 164 264 188C284 168 318 176 332 214Z"
          fill="#FFF8FA"
          stroke="#F1D5E0"
          strokeWidth="1.2"
        />

        {/* Emerging pink & pearl-white blooms */}
        <g>
          {/* Left blush rose */}
          <circle cx="172" cy="184" r="32" fill="#F4A8C4" />
          <circle cx="172" cy="182" r="22" fill="#E686AA" />
          <circle cx="172" cy="181" r="12" fill="#C95985" />
          {/* Right pearl-white lily/rose */}
          <circle cx="288" cy="184" r="32" fill="#FFF9FB" stroke="#F0D7E2" strokeWidth="1.2" />
          <circle cx="288" cy="182" r="21" fill="#FCE4EC" />
          <circle cx="288" cy="182" r="7" fill="#E5C35C" />
          {/* Centerpiece raspberry-blush rose */}
          <circle cx="230" cy="162" r="38" fill="#F8C8DC" />
          <circle cx="230" cy="160" r="26" fill="#E37AA2" />
          <circle cx="230" cy="159" r="14" fill="#C2185B" />
          {/* Upper pearl buds */}
          <circle cx="200" cy="144" r="18" fill="#FFF9FB" stroke="#EDD1DD" strokeWidth="1" />
          <circle cx="262" cy="146" r="18" fill="#FCE4EC" />
        </g>

        {/* Floating rose petals & subtle gold motes */}
        <path d="M126 118C136 106 150 112 142 126C136 136 120 130 126 118Z" fill="#F4A8C4" />
        <path d="M326 104C338 94 350 104 340 118C332 126 318 116 326 104Z" fill="#FCE4EC" stroke="#E8B8CB" />
        <path d="M232 92C242 82 252 90 244 102C236 110 224 102 232 92Z" fill="#E88AAE" />
        <circle cx="154" cy="96" r="3.5" fill="#E5C35C" />
        <circle cx="304" cy="84" r="3" fill="#D4AF37" />
        <circle cx="268" cy="112" r="2.5" fill="#E5C35C" />

        {/* Pearl-white luxury box interior lip */}
        <rect x="122" y="206" width="216" height="22" rx="8" fill="url(#pearlBoxInside)" />

        {/* Pearl-white luxury box body */}
        <rect
          x="118"
          y="214"
          width="224"
          height="164"
          rx="16"
          fill="url(#pearlBoxFront)"
          stroke="#E7CBD6"
          strokeWidth="1.5"
        />
        {/* Champagne gold bezel trim */}
        <rect x="118" y="214" width="224" height="5" rx="2.5" fill="url(#goldTrim)" />
        {/* Stepped plinth base */}
        <rect
          x="112"
          y="366"
          width="236"
          height="16"
          rx="8"
          fill="#F9ECF1"
          stroke="#E4C6D2"
          strokeWidth="1.2"
        />

        {/* Vertical blush satin ribbon + sculpted bow resting gently on front */}
        <rect x="212" y="219" width="36" height="159" fill="url(#blushSatin)" opacity="0.92" />
        <g transform="translate(230 244)">
          <path
            d="M0 0C-28 -26 -64 -20 -58 4C-52 24 -16 14 0 0Z"
            fill="url(#blushSatin)"
          />
          <path
            d="M0 0C28 -26 64 -20 58 4C52 24 16 14 0 0Z"
            fill="url(#blushSatin)"
          />
          <path d="M-8 6L-32 62L-16 54L-4 66L0 10Z" fill="#DF81A5" />
          <path d="M8 6L32 62L16 54L4 66L0 10Z" fill="#EA95B6" />
          <ellipse cx="0" cy="0" rx="12" ry="9" fill="#D46A92" />
        </g>
      </svg>
    </div>
  );
};
