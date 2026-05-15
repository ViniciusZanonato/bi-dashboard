type BadgeVariant = 'blue' | 'green' | 'red' | 'yellow' | 'purple' | 'cyan' | 'gray';

const variantStyles: Record<BadgeVariant, string> = {
  blue:   'bg-blue-500/15 text-blue-400 border-blue-500/30',
  green:  'bg-green-500/15 text-green-400 border-green-500/30',
  red:    'bg-red-500/15 text-red-400 border-red-500/30',
  yellow: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
  purple: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
  cyan:   'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  gray:   'bg-slate-500/15 text-slate-400 border-slate-500/30',
};

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

export default function Badge({ children, variant = 'blue', className = '' }: BadgeProps) {
  return (
    <span
      className={`
        inline-flex items-center gap-1 px-2 py-0.5
        text-xs font-medium rounded-full border
        ${variantStyles[variant]}
        ${className}
      `}
    >
      {children}
    </span>
  );
}
