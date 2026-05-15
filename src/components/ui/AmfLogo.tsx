interface AmfLogoProps {
  className?: string;
  compact?: boolean;
}

const orgName = process.env.NEXT_PUBLIC_ORG_NAME ?? 'BI Dashboard';

export default function AmfLogo({ className = '', compact = false }: AmfLogoProps) {
  const initials = orgName
    .split(/\s+/)
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <svg
        viewBox="0 0 56 56"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        style={{ width: compact ? 36 : 44, height: compact ? 36 : 44 }}
        aria-hidden="true"
      >
        <circle cx="28" cy="28" r="26.5" stroke="var(--amf-logo-gold, #c8973a)" strokeWidth="1.2" opacity="0.6" />
        <circle cx="28" cy="28" r="22" stroke="var(--amf-logo-gold, #c8973a)" strokeWidth="0.7" opacity="0.35" />
        <text
          x="28"
          y="32"
          textAnchor="middle"
          fill="var(--amf-logo-gold, #c8973a)"
          fontSize={initials.length > 2 ? '9' : '11'}
          fontWeight="700"
          fontFamily="'DM Sans', sans-serif"
          letterSpacing="1.5"
        >
          {initials}
        </text>
      </svg>

      {!compact && (
        <div className="flex flex-col leading-tight">
          <span
            style={{
              fontFamily: "'Instrument Serif', Georgia, serif",
              fontSize: '0.95rem',
              fontWeight: 400,
              color: 'var(--amf-logo-text, #e4eaf4)',
              letterSpacing: '0.04em',
            }}
          >
            {orgName}
          </span>
        </div>
      )}
    </div>
  );
}
