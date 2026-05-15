'use client';

import { SellerRow } from '@/types/dashboard';
import { Medal } from 'lucide-react';
import { TV } from '@/lib/tv-scale';
import { cn } from '@/lib/utils';

const rankColors = ['#c8973a', 'var(--color-on-surface-secondary)', '#cd7f32'];
const formatBRL = (value: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value);
const formatSharedCount = (value: number) =>
  new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);

function clampRem(min: number, preferred: string, max: number): string {
  return `clamp(${Math.min(min, max).toFixed(2)}rem, ${preferred}, ${Math.max(min, max).toFixed(2)}rem)`;
}

function RankBadge({ rank, isTV, size }: { rank: number, isTV?: boolean, size: number }) {
  if (rank === 0) return <span className="text-on-surface-tertiary" style={{ fontSize: `${size}rem`, fontWeight: 900 }}>—</span>;
  const color = rankColors[rank - 1] ?? 'var(--color-text-muted)';
  if (rank <= 3) {
    return <Medal size={isTV ? Math.round(size * 24) : 20} style={{ color }} strokeWidth={2.6} />;
  }
  return (
    <span style={{ 
      fontFamily: 'var(--font-mono)', 
      fontSize: `${size}rem`, 
      color: 'var(--color-text-muted)', 
      fontWeight: 900 
    }}>
      {rank}
    </span>
  );
}

export default function SellerTable({
  sellers,
  isTV = false,
  setor = 'extensao',
}: {
  sellers: SellerRow[],
  isTV?: boolean,
  setor?: 'extensao' | 'vestibular' | 'all',
}) {
  // Sellers are already sorted by the transformer
  const sorted = sellers;
  const isVestibular = setor === 'vestibular';
  const rowCount = Math.max(sorted.length, 1);
  const density = isTV ? Math.max(0.84, Math.min(1.32, 10 / Math.max(rowCount, 7.5))) : 1;
  const tableGap = isTV ? Math.max(2, Math.round(TV.xs(isTV) * 0.5 * density)) : 0;
  const rowPadding = isTV ? Math.max(8, Math.round(TV.tableRowPadding(isTV) * density)) : 16;
  const rowSidePadding = isTV ? Math.max(8, Math.round(TV.sm(isTV) * 0.85)) : 12;
  const avatarSize = isTV ? Math.max(42, Math.round(54 * TV.getDynamicScale(isTV) * density)) : 40;
  const rankSize = isTV ? Math.max(1.15, TV.v(0.9, 1.58, isTV) * density) : 0.85;
  const headerFontSize = isTV ? clampRem(0.78 * density, '1.15cqw', 1.12 * density) : `${TV.tableHeaderSize(isTV)}rem`;
  const nameFontSize = isTV ? clampRem(0.82 * density, '1.72cqw', 1.32 * density) : `${TV.tableCellSize(isTV)}rem`;
  const valueFontSize = isTV ? clampRem(1.08 * density, '2.65cqw', 2.0 * density) : `${TV.tableDataSize(isTV)}rem`;
  const moneyFontSize = isTV ? clampRem(0.92 * density, '1.65cqw', 1.36 * density) : `${TV.tableCellSize(isTV)}rem`;
  const percentFontSize = isTV ? clampRem(0.95 * density, '1.85cqw', 1.42 * density) : `${TV.v(0.85, 1.6, isTV)}rem`;

  const cols = isTV
    ? ['#', 'Vendedor', 'Total', 'Ganhos', isVestibular ? 'Agendamento' : 'Valor', 'Conversão']
    : ['#', 'Vendedor', 'Total', 'Ganhos', isVestibular ? 'Agendamento' : 'Valor vendido', 'Conversão'];

  return (
    <div 
      className={cn(
        "flex flex-col h-full dashboard-surface transition-shadow duration-300",
        !isTV && "p-6 gap-6"
      )}
      style={{ 
        padding: isTV ? `${Math.round(TV.md(isTV) * 0.82)}px` : undefined,
        gap: isTV ? `${Math.max(6, Math.round(TV.xs(isTV) * 0.8))}px` : undefined
      }}
    >
      <div className={cn("flex flex-col items-center text-center mt-1", isTV ? 'mb-1' : 'mb-2')}>
        <span 
          className="uppercase font-bold tracking-[0.18em] text-on-surface-secondary mb-1 opacity-90"
          style={{ fontSize: isTV ? clampRem(0.78, '1.1cqw', TV.eyebrow(isTV)) : `${TV.eyebrow(isTV)}rem`, fontWeight: 900 }}
        >
          Performance Individual
        </span>
        <h2 
          className="font-extrabold text-[var(--brand)] leading-tight tracking-tight uppercase"
          style={{ fontSize: isTV ? clampRem(1.0, '1.95cqw', TV.subtitle(isTV) * 1.08) : `${TV.subtitle(isTV)}rem` }}
        >
          Ranking de Vendedores
        </h2>
      </div>

      <div
        className="overflow-hidden pb-0 px-1 flex-1 min-h-0"
        style={{ containerType: isTV ? 'inline-size' : undefined }}
      >
        <table
          className="w-full h-full"
          style={{
            borderCollapse: 'separate',
            borderSpacing: isTV ? `0 ${tableGap}px` : '0',
            tableLayout: 'fixed',
          }}
        >
          <colgroup>
            <col style={{ width: '7%' }} />
            <col style={{ width: '31%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '20%' }} />
            <col style={{ width: '22%' }} />
          </colgroup>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
              {cols.map((h) => (
                <th key={h} style={{
                  textAlign: h === 'Vendedor' ? 'left' : 'center',
                  padding: h === 'Vendedor' ? (isTV ? `0 ${rowSidePadding}px ${Math.max(6, Math.round(TV.xs(isTV) * 0.8))}px` : '0 16px 12px 16px') : (isTV ? `0 ${Math.round(rowSidePadding * 0.6)}px ${Math.max(6, Math.round(TV.xs(isTV) * 0.8))}px` : '0 12px 12px'),
                  fontSize: headerFontSize, 
                  fontWeight: 900, 
                  letterSpacing: isTV ? '0.08em' : '0.12em',
                  textTransform: 'uppercase', 
                  color: 'var(--color-text-muted)',
                  fontFamily: 'var(--font-sans)',
                  lineHeight: 1.05,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody style={{ height: isTV ? '100%' : undefined }}>
             {sorted.map((s) => (
               <tr key={s.name}
                 className="group transition-all duration-200 border-b last:border-0 hover:bg-[var(--color-bg-card-hover)] relative"
                 style={{ borderColor: 'var(--color-border-subtle)', height: isTV ? `${100 / rowCount}%` : undefined }}
               >
                 <td style={{ 
                   padding: isTV ? `${rowPadding}px ${Math.round(rowSidePadding * 0.45)}px` : '16px 12px', 
                   textAlign: 'center', 
                   position: 'relative' 
                 }}>
                   {/* Hover Highlight line */}
                   <div className="absolute left-0 top-0 bottom-0 w-1 bg-[var(--color-accent)] opacity-0 group-hover:opacity-100 transition-opacity" />

                   <div className="flex items-center justify-center transition-transform group-hover:scale-110">
                    <RankBadge rank={s.rank} isTV={isTV} size={rankSize} />
                   </div>
                 </td>
 
                 <td style={{ padding: isTV ? `${rowPadding}px ${rowSidePadding}px` : '16px 16px' }}>
                   <div className="flex items-center min-w-0" style={{ gap: isTV ? Math.max(8, Math.round(TV.xs(isTV) * 0.9)) : 16 }}>
                     <div 
                       className="flex shrink-0 items-center justify-center font-black transition-all shadow-sm group-hover:border-accent group-hover:shadow-md rounded-xl"
                       style={{
                         width: isTV ? `${avatarSize}px` : '40px',
                         height: isTV ? `${avatarSize}px` : '40px',
                         fontSize: isTV ? clampRem(0.85 * density, '1.35cqw', 1.18 * density) : `${TV.v(0.875, 1.25, isTV)}rem`,
                         background: 'var(--color-bg-subtle)',
                         color: 'var(--color-text-secondary)',
                         fontFamily: 'var(--font-sans)',
                         border: '1px solid var(--color-border)',
                       }}>
                       {s.name.charAt(0).toUpperCase()}
                     </div>
                     <div className="flex flex-col min-w-0">
                        <span style={{
                          fontSize: nameFontSize, 
                          fontWeight: 900, 
                          color: 'var(--color-text-primary)',
                          fontFamily: 'var(--font-sans)', 
                          letterSpacing: 0,
                          lineHeight: 1.05,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}>
                          {s.name === 'Sem Responsável' ? (
                            <span style={{ color: 'var(--color-text-muted)', fontStyle: 'italic', fontWeight: 900 }}>
                              {s.name}
                            </span>
                          ) : s.name}
                        </span>
                     </div>
                   </div>
                 </td>
 
                 <td style={{ padding: isTV ? `${rowPadding}px ${Math.round(rowSidePadding * 0.65)}px` : '16px 12px', textAlign: 'center' }}>
                   <span style={{ 
                     fontFamily: 'var(--font-mono)', 
                     fontSize: valueFontSize, 
                     color: 'var(--color-text-secondary)', 
                     fontWeight: 900,
                     lineHeight: 1,
                   }}>
                     {formatSharedCount(s.leads)}
                   </span>
                 </td>

                  <td style={{ padding: isTV ? `${rowPadding}px ${Math.round(rowSidePadding * 0.65)}px` : '16px 12px', textAlign: 'center' }}>
                    <span style={{ 
                      fontFamily: 'var(--font-mono)', 
                      fontSize: valueFontSize, 
                      fontWeight: 900, 
                      color: 'var(--color-green)', 
                      lineHeight: 1,
                      textShadow: '0 0 10px rgba(16, 185, 129, 0.2)' 
                    }}>
                      {formatSharedCount(s.sales)}
                    </span>
                  </td>

                  <td style={{ 
                    padding: isTV ? `${rowPadding}px ${Math.round(rowSidePadding * 0.75)}px` : '16px 12px', 
                    textAlign: 'center'
                  }}>
                    <span style={{ 
                      fontFamily: 'var(--font-mono)', 
                      fontSize: moneyFontSize, 
                      color: 'var(--color-text-primary)', 
                      fontWeight: 900,
                      lineHeight: 1,
                      whiteSpace: 'nowrap',
                    }}>
                      {isVestibular ? formatSharedCount(s.meetings) : (s.revenue > 0 ? formatBRL(s.revenue) : '—')}
                    </span>
                  </td>
 
                  <td style={{ 
                    padding: isTV ? `${rowPadding}px ${rowSidePadding}px` : '16px 12px'
                  }}>
                    <div className="flex items-center justify-center" style={{ gap: isTV ? Math.max(8, Math.round(TV.xs(isTV) * 0.9)) : 24 }}>
                     <div 
                       className="flex-1 rounded-full overflow-hidden" 
                       style={{ 
                         height: isTV ? Math.max(8, Math.round(10 * TV.getDynamicScale(isTV) * density)) : 6, 
                         background: 'var(--color-bg-subtle)', 
                         border: '1px solid var(--color-border-subtle)' 
                       }}
                     >
                       <div style={{
                         height: '100%', borderRadius: 5,
                         width: `${Math.min(s.conversionRate, 100)}%`,
                         background: `linear-gradient(90deg, var(--color-accent), var(--color-teal))`,
                         boxShadow: `0 0 10px ${s.conversionRate > 20 ? 'var(--color-accent)66' : 'transparent'}`,
                         transition: 'width 1.2s cubic-bezier(0.34, 1.56, 0.64, 1)',
                       }} />
                     </div>
                     <span style={{ 
                       fontFamily: 'var(--font-mono)', 
                       fontSize: percentFontSize, 
                       color: 'var(--color-text-primary)', 
                       fontWeight: 900, 
                       minWidth: isTV ? Math.round(74 * TV.getDynamicScale(isTV)) : 48, 
                       textAlign: 'right' 
                     }}>
                       {s.conversionRate.toFixed(1)}%
                     </span>
                   </div>
                 </td>
               </tr>
             ))}
          </tbody>
        </table>

        {sellers.length === 0 && (
          <p style={{ 
            textAlign: 'center', 
            color: 'var(--color-text-muted)', 
            padding: '3rem 0', 
            fontSize: `${TV.subtitle(isTV)}rem`, 
            fontWeight: 900 
          }}>
            Nenhum dado de vendedor encontrado no período.
          </p>
        )}
      </div>
    </div>
  );
}
