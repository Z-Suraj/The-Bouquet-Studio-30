export function SatinBowAccent({ className = 'w-14 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 56"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M58 28C46 14 26 8 18 17C11 25 22 36 38 35C48 34 55 31 58 28Z"
        stroke="#C2185B"
        strokeWidth="1.6"
        fill="#FCE4EC"
      />
      <path
        d="M62 28C74 14 94 8 102 17C109 25 98 36 82 35C72 34 65 31 62 28Z"
        stroke="#C2185B"
        strokeWidth="1.6"
        fill="#FCE4EC"
      />
      <path
        d="M57 31C50 40 42 48 32 52"
        stroke="#C2185B"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M63 31C70 40 78 48 88 52"
        stroke="#C2185B"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="60" cy="28" r="5" fill="#C2185B" />
      <circle cx="60" cy="28" r="2" fill="#D4AF37" />
    </svg>
  );
}

export function ChapterRibbonHeader({
  chapter,
  title,
  subtitle,
  align = 'left',
}: {
  chapter: string;
  title: string;
  subtitle?: string;
  align?: 'left' | 'center';
}) {
  const centered = align === 'center';
  return (
    <div className={centered ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}>
      <div
        className={`flex items-center gap-3 text-xs font-medium tracking-[0.22em] text-[#C2185B] uppercase ${
          centered ? 'justify-center' : ''
        }`}
      >
        <span>{chapter}</span>
        <span className="h-px w-10 bg-[#D4AF37]/70" aria-hidden="true" />
      </div>
      <h2 className="mt-3 font-editorial text-4xl font-semibold leading-[1.08] tracking-tight text-[#512D3B] sm:text-5xl">
        {title}
      </h2>
      {subtitle && (
        <p className="mt-4 text-sm leading-relaxed text-[#512D3B]/75 sm:text-base">{subtitle}</p>
      )}
    </div>
  );
}
