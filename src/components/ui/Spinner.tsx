export default function Spinner({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sizeMap = { sm: 'w-4 h-4', md: 'w-8 h-8', lg: 'w-12 h-12' };
  return (
    <div
      className={`${sizeMap[size]} animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-accent-blue)]`}
    />
  );
}
