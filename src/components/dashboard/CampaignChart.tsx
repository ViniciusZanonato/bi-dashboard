'use client';

import React from 'react';
import { CampaignStat } from '@/types/dashboard';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { cn } from '@/lib/utils';
import { TVChartWrapper, getChartFontSize } from '@/components/ui/TVChartWrapper';
import { TV } from '@/lib/tv-scale';

interface CampaignChartProps {
  campaigns: CampaignStat[];
  isTV?: boolean;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="p-3 border rounded-lg shadow-xl bg-surface-variant border-border backdrop-blur-md">
        <p className="font-bold mb-2 text-on-surface text-xs">{label}</p>
        <div className="space-y-1">
          <p className="text-[10px] text-on-surface-secondary flex justify-between gap-4">
            Leads: <span className="text-on-surface font-mono font-bold">{data.leads}</span>
          </p>
          <p className="text-[10px] text-on-surface-secondary flex justify-between gap-4">
            Vendas: <span className="text-on-surface font-mono font-bold">{data.conversions}</span>
          </p>
          <p className="text-[10px] text-on-surface-secondary flex justify-between gap-4 border-t border-border pt-1 mt-1">
            Conversão: <span className="text-gold font-bold">{data.conversionRate.toFixed(1)}%</span>
          </p>
        </div>
      </div>
    );
  }
  return null;
};

export default function CampaignChart({ campaigns = [], isTV = false }: CampaignChartProps) {
  const data = Array.isArray(campaigns) ? campaigns.slice(0, 10) : [];
  const chartFonts = getChartFontSize(isTV);

  return (
    <TVChartWrapper
      title="Rastreio de Campanhas"
      subtitle="Top 10 por origem"
      className="h-full"
      height={isTV ? 'tall' : 'default'}
    >
      <div className="flex-1 min-h-[250px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={false} />
            <XAxis type="number" hide />
            <YAxis 
              dataKey="campaign" 
              type="category" 
              width={Math.round(TV.v(100, 250, isTV))}
              tick={{ fill: 'var(--color-on-surface)', fontSize: chartFonts.tick, fontWeight: 700 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'var(--color-surface-hover)' }} />
            <Bar 
              dataKey="leads" 
              radius={[0, 4, 4, 0]} 
              barSize={Math.round(TV.v(15, 40, isTV))}
              isAnimationActive={!isTV}
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={index === 0 ? 'var(--color-gold)' : 'oklch(85% 0.15 85 / 40%)'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-4 overflow-x-auto" style={{ marginTop: isTV ? `${TV.sm(isTV)}px` : undefined }}>
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border">
              <th 
                className={cn("py-3 font-black text-on-surface-tertiary uppercase tracking-widest", !isTV && "text-[10px]")}
                style={{ fontSize: isTV ? `${TV.tableHeaderSize(isTV)}rem` : undefined }}
              >
                Campanha
              </th>
              <th 
                className={cn("py-3 font-black text-on-surface-tertiary uppercase tracking-widest text-center", !isTV && "text-[10px]")}
                style={{ fontSize: isTV ? `${TV.tableHeaderSize(isTV)}rem` : undefined }}
              >
                Leads
              </th>
              <th 
                className={cn("py-3 font-black text-on-surface-tertiary uppercase tracking-widest text-center", !isTV && "text-[10px]")}
                style={{ fontSize: isTV ? `${TV.tableHeaderSize(isTV)}rem` : undefined }}
              >
                Conv.
              </th>
              <th 
                className={cn("py-3 font-black text-on-surface-tertiary uppercase tracking-widest text-center", !isTV && "text-[10px]")}
                style={{ fontSize: isTV ? `${TV.tableHeaderSize(isTV)}rem` : undefined }}
              >
                Taxa
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.map((stat, i) => (
              <tr key={i} className="hover:bg-surface-hover transition-colors group">
                <td 
                  className={cn("py-3 text-on-surface font-bold truncate max-w-[200px]", !isTV && "text-[11px]")} 
                  title={stat.campaign}
                  style={{ 
                    fontSize: isTV ? `${TV.tableCellSize(isTV)}rem` : undefined,
                    paddingTop: isTV ? `${TV.tableRowPadding(isTV)}px` : undefined,
                    paddingBottom: isTV ? `${TV.tableRowPadding(isTV)}px` : undefined
                  }}
                >
                  {stat.campaign}
                </td>
                <td 
                  className={cn("py-3 text-on-surface-secondary text-center font-mono font-black", !isTV && "text-[11px]")}
                  style={{ 
                    fontSize: isTV ? `${TV.tableDataSize(isTV)}rem` : undefined,
                    paddingTop: isTV ? `${TV.tableRowPadding(isTV)}px` : undefined,
                    paddingBottom: isTV ? `${TV.tableRowPadding(isTV)}px` : undefined
                  }}
                >
                  {stat.leads}
                </td>
                <td 
                  className={cn("py-3 text-on-surface-secondary text-center font-mono font-black", !isTV && "text-[11px]")}
                  style={{ 
                    fontSize: isTV ? `${TV.tableDataSize(isTV)}rem` : undefined,
                    paddingTop: isTV ? `${TV.tableRowPadding(isTV)}px` : undefined,
                    paddingBottom: isTV ? `${TV.tableRowPadding(isTV)}px` : undefined
                  }}
                >
                  {stat.conversions}
                </td>
                <td 
                  className="py-3 text-center"
                  style={{ 
                    paddingTop: isTV ? `${TV.tableRowPadding(isTV)}px` : undefined,
                    paddingBottom: isTV ? `${TV.tableRowPadding(isTV)}px` : undefined
                  }}
                >
                  <span 
                    className={cn(
                      "px-3 py-1 rounded-full font-black",
                      !isTV && "text-[10px]",
                      stat.conversionRate > 10 ? 'bg-green/20 text-green' : 'bg-gold/20 text-gold'
                    )}
                    style={{ fontSize: isTV ? `${TV.v(0.625, 1.2, isTV)}rem` : undefined }}
                  >
                    {stat.conversionRate.toFixed(1)}%
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </TVChartWrapper>
  );
}
