import React from 'react';
import { SegmentConversion } from '@/types/dashboard';
import { TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TV } from '@/lib/tv-scale';

interface SegmentConversionTableProps {
  data: SegmentConversion[];
  totalMeta: number;
  isTV?: boolean;
}

const SegmentConversionTable: React.FC<SegmentConversionTableProps> = ({ data, totalMeta, isTV = false }) => {
  const totalConverted = data.reduce((sum, item) => sum + item.convertedLeads, 0);
  const totalLeads = data.reduce((sum, item) => sum + item.totalLeads, 0);
  const overallReached = totalMeta > 0 ? (totalConverted / totalMeta) * 100 : 0;
  const avgConversion = totalLeads > 0 ? (totalConverted / totalLeads) * 100 : 0;
  const rowShouldStretch = data.length > 0 && data.length <= 7;
  const headerNumberSize = TV.v(1.5, 4.2, isTV);
  const rowLabelSize = TV.tableCellSize(isTV) * (isTV ? 1.12 : 0.9);
  const rowNumberSize = TV.tableDataSize(isTV) * (isTV ? 1.34 : 0.9);
  const rowPrimaryNumberSize = TV.tableDataSize(isTV) * (isTV ? 1.55 : 0.9);
  const rowMetaSize = TV.tableDataSize(isTV) * (isTV ? 1.28 : 1);
  const rowMetaPercentSize = TV.tableCellSize(isTV) * (isTV ? 1.08 : 1);
  const footerNumberSize = TV.title(isTV) * (isTV ? 1.22 : 1);
  const columns = isTV 
    ? `minmax(0,1.55fr) minmax(${Math.round(100 * TV.getDynamicScale(isTV))}px,0.58fr) minmax(${Math.round(140 * TV.getDynamicScale(isTV))}px,0.7fr) minmax(${Math.round(130 * TV.getDynamicScale(isTV))}px,0.68fr) minmax(${Math.round(120 * TV.getDynamicScale(isTV))}px,0.68fr) minmax(${Math.round(150 * TV.getDynamicScale(isTV))}px,0.9fr)`
    : 'minmax(0,1.55fr) minmax(72px,0.58fr) minmax(96px,0.7fr) minmax(88px,0.68fr) minmax(88px,0.68fr) minmax(100px,0.9fr)';

  return (
    <div 
      className={cn(
        "flex flex-col dashboard-surface h-full animate-fade-in",
        !isTV && "p-6"
      )}
      style={{ padding: isTV ? `${TV.md(isTV)}px` : undefined }}
    >
      <div 
        className="flex items-center justify-between border-b border-border-subtle" 
        style={{ paddingBottom: isTV ? `${TV.sm(isTV)}px` : '1.5rem' }}
      >
        <div>
          <p 
            className="uppercase font-bold tracking-[0.16em] text-on-surface-secondary opacity-90"
            style={{ 
              fontSize: `${TV.eyebrow(isTV)}rem`,
              marginBottom: isTV ? `${TV.xs(isTV)}px` : '4px' 
            }}
          >
            Metas por Frente
          </p>
          <h3 
            className="font-black text-[var(--brand)] uppercase"
            style={{ fontSize: `${TV.subtitle(isTV)}rem` }}
          >
            Performance Vestibular
          </h3>
        </div>
        <div className="text-right">
          <p className="tabular-nums text-on-surface font-black" style={{ fontSize: `${headerNumberSize}rem`, lineHeight: 0.95 }}>
            {totalConverted}
            <span className="text-on-surface-tertiary font-black" style={{ fontSize: `${TV.subtitle(isTV) * (isTV ? 1.12 : 1)}rem` }}> / {totalMeta}</span>
          </p>
          <div className="flex items-center justify-end gap-3 mt-1">
            <div
              className="rounded-full overflow-hidden bg-surface-variant shadow-inner"
              style={{
                height: isTV ? Math.round(9 * TV.getDynamicScale(isTV)) : 8,
                width: isTV ? Math.round(170 * TV.getDynamicScale(isTV)) : 128,
              }}
            >
              <div
                className="h-full transition-all duration-1000"
                style={{ width: `${Math.min(overallReached, 100)}%`, background: 'var(--brand)', boxShadow: '0 0 10px var(--brand)' }}
              />
            </div>
            <span className="text-gold font-black tabular-nums" style={{ fontSize: `${TV.dataLabel(isTV) * (isTV ? 1.18 : 1)}rem` }}>
              {overallReached.toFixed(0)}%
            </span>
          </div>
        </div>
      </div>

      <div className="mt-2 flex min-h-0 flex-1 flex-col">
        <div
          className="grid items-center border-b border-border/50 text-on-surface-tertiary"
          style={{ 
            gridTemplateColumns: columns,
            paddingBottom: isTV ? `${TV.sm(isTV)}px` : '0.75rem' 
          }}
        >
          <span className={cn("font-black uppercase tracking-widest", isTV ? "text-base" : "text-[11px]")} style={{ fontSize: isTV ? `${TV.tableHeaderSize(isTV) * 0.85}rem` : undefined }}>Frente</span>
          <span className={cn("text-center font-black uppercase tracking-widest", isTV ? "text-base" : "text-[11px]")} style={{ fontSize: isTV ? `${TV.tableHeaderSize(isTV) * 0.85}rem` : undefined }}>Leads</span>
          <span className={cn("text-center font-black uppercase tracking-widest", isTV ? "text-base" : "text-[11px]")} style={{ fontSize: isTV ? `${TV.tableHeaderSize(isTV) * 0.85}rem` : undefined }}>Agendamento</span>
          <span className={cn("text-center font-black uppercase tracking-widest", isTV ? "text-base" : "text-[11px]")} style={{ fontSize: isTV ? `${TV.tableHeaderSize(isTV) * 0.85}rem` : undefined }}>Matrículas</span>
          <span className={cn("text-center font-black uppercase tracking-widest", isTV ? "text-base" : "text-[11px]")} style={{ fontSize: isTV ? `${TV.tableHeaderSize(isTV) * 0.85}rem` : undefined }}>Conv.</span>
          <span className={cn("text-right font-black uppercase tracking-widest", isTV ? "text-base" : "text-[11px]")} style={{ fontSize: isTV ? `${TV.tableHeaderSize(isTV) * 0.85}rem` : undefined }}>Meta</span>
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          {data.map((item) => (
            <div
              key={item.segment}
              className={cn(
                "grid items-center border-b border-border/30 transition-colors hover:bg-surface-variant/30",
                rowShouldStretch && "flex-1"
              )}
              style={{ 
                gridTemplateColumns: columns,
                gap: isTV ? `${TV.xs(isTV)}px` : '1rem',
                paddingTop: isTV ? `${TV.tableRowPadding(isTV)}px` : '1rem',
                paddingBottom: isTV ? `${TV.tableRowPadding(isTV)}px` : '1rem',
                minHeight: rowShouldStretch ? (isTV ? `${Math.round(72 * TV.getDynamicScale(isTV))}px` : '72px') : undefined
              }}
            >
              <div className="pr-3">
                <p className="font-black text-on-surface leading-tight" style={{ fontSize: `${rowLabelSize}rem` }}>
                  {item.segment}
                </p>
              </div>
              <div className="text-center tabular-nums text-on-surface-secondary font-black" style={{ fontSize: `${rowNumberSize}rem`, lineHeight: 1 }}>
                {item.totalLeads}
              </div>
              <div className="text-center tabular-nums text-on-surface-secondary font-black" style={{ fontSize: `${rowNumberSize}rem`, lineHeight: 1 }}>
                {item.scheduledLeads}
              </div>
              <div className="text-center tabular-nums text-on-surface font-black" style={{ fontSize: `${rowPrimaryNumberSize}rem`, lineHeight: 1 }}>
                {item.convertedLeads}
              </div>
              <div className="text-center tabular-nums text-gold font-black" style={{ fontSize: `${rowNumberSize}rem`, lineHeight: 1 }}>
                {item.conversionRate.toFixed(1)}%
              </div>
              <div className="flex flex-col items-end text-right">
                {item.meta > 0 ? (
                  <>
                    <span className="tabular-nums text-on-surface font-black leading-none" style={{ fontSize: `${rowMetaSize}rem` }}>
                      {item.convertedLeads} / {item.meta}
                    </span>
                    <span
                      className={cn(
                        "mt-1 tabular-nums font-bold",
                        item.reachedPercentage >= 100 ? "text-green" : "text-on-surface-tertiary"
                      )}
                      style={{ fontSize: `${rowMetaPercentSize}rem` }}
                    >
                      {item.reachedPercentage.toFixed(0)}%
                    </span>
                  </>
                ) : (
                  <span className="text-on-surface-tertiary">—</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div 
        className="mt-2 flex items-center justify-between border-t border-border-subtle" 
        style={{ paddingTop: isTV ? `${TV.sm(isTV)}px` : '1.5rem' }}
      >
        <div>
          <p className="text-on-surface-tertiary font-bold uppercase tracking-widest" style={{ fontSize: `${TV.eyebrow(isTV)}rem` }}>
            Conversão Média
          </p>
          <p className="text-on-surface font-black" style={{ fontSize: `${footerNumberSize}rem`, lineHeight: 1 }}>
            {avgConversion.toFixed(1)}%
          </p>
        </div>
        <div 
          className="flex items-center gap-3 rounded-xl shadow-lg"
          style={{ 
            background: 'var(--brand-soft)',
            border: '1px solid var(--brand-line)',
            paddingLeft: isTV ? `${TV.sm(isTV)}px` : '1rem',
            paddingRight: isTV ? `${TV.sm(isTV)}px` : '1rem',
            paddingTop: isTV ? `${TV.xs(isTV)}px` : '0.6rem',
            paddingBottom: isTV ? `${TV.xs(isTV)}px` : '0.6rem'
          }}
        >
          <TrendingUp size={isTV ? Math.round(24 * TV.getDynamicScale(isTV)) : 16} className="text-[var(--brand)]" />
          <span className="text-[var(--brand)] font-black uppercase tracking-widest" style={{ fontSize: `${TV.v(0.78, 1.1, isTV)}rem` }}>
            Foco Comercial
          </span>
        </div>
      </div>
    </div>
  );
};

export default SegmentConversionTable;
