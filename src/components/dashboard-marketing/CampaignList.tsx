'use client';

import React from 'react';
import { TV } from '@/lib/tv-scale';
import { MarketingCampaignMetric } from '@/lib/marketing/metrics';
import { EmptyState } from '@/components/ui/EmptyState';
import { Panel, PanelHeading } from '@/components/ui/Panel';

const fmtInt = (value: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(value);
const fmtMoney = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(value);

function statusLabel(campaign: MarketingCampaignMetric) {
  const status = campaign.effectiveStatus || campaign.status || campaign.configuredStatus;
  if (campaign.isActive) return 'ativa';
  if (!status) return 'desativada';
  return `desativada (${status.toLowerCase().replace(/_/g, ' ')})`;
}

interface CampaignListProps {
  campaigns: MarketingCampaignMetric[];
  isTV: boolean;
}

export function CampaignList({ campaigns, isTV }: CampaignListProps) {
  return (
    <Panel
      isTV={isTV}
      padding="sm"
      layout="flex"
      style={{
        height: '100%',
        flexDirection: 'column',
        gap: Math.max(3, TV.xs(isTV)),
      }}
    >
      <PanelHeading eyebrow="Meta Ads" title="Campanhas" isTV={isTV} />

      <div
        style={{
          overflowY: 'auto',
          overflowX: 'hidden',
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: Math.max(3, Math.round(TV.xs(isTV) * 0.55)),
          scrollbarWidth: 'thin',
        }}
      >
        {campaigns.length > 0 ? campaigns.map((campaign) => {
          const max = Math.max(...campaigns.map((item) => item.spend), 1);
          const pct = Math.max(4, Math.round((campaign.spend / max) * 100));
          return (
            <div key={campaign.id || campaign.name} style={{ display: 'grid', gap: Math.max(2, Math.round(TV.xs(isTV) * 0.45)) }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: TV.xs(isTV), alignItems: 'baseline' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: TV.xs(isTV), minWidth: 0 }}>
                    <span
                      style={{
                        width: TV.v(7, 13, isTV),
                        height: TV.v(7, 13, isTV),
                        borderRadius: 999,
                        background: campaign.isActive ? 'var(--pos)' : 'var(--warn)',
                        flex: '0 0 auto',
                      }}
                    />
                    <div
                      style={{
                        color: 'var(--ink-0)',
                        fontSize: `${TV.eyebrow(isTV)}rem`,
                        fontWeight: 700,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {campaign.name}
                    </div>
                  </div>
                  <div
                    style={{
                      color: 'var(--ink-3)',
                      fontSize: `${TV.eyebrow(isTV) * 0.78}rem`,
                      fontFamily: 'var(--font-mono)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {statusLabel(campaign)}
                  </div>
                </div>
                <div
                  style={{
                    color: 'var(--brand)',
                    fontSize: `${TV.eyebrow(isTV)}rem`,
                    fontFamily: 'var(--font-mono)',
                    fontWeight: 800,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {fmtMoney(campaign.spend)}
                </div>
              </div>
              <div style={{ height: TV.v(3, 7, isTV), borderRadius: 999, background: 'var(--line)', overflow: 'hidden' }}>
                <div style={{ width: `${pct}%`, height: '100%', borderRadius: 999, background: 'var(--brand)' }} />
              </div>
              <div
                style={{
                  display: 'flex',
                  gap: TV.sm(isTV),
                  color: 'var(--ink-3)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: `${TV.eyebrow(isTV) * 0.82}rem`,
                }}
              >
                <span>{fmtInt(campaign.impressions)} imp.</span>
                <span>CTR {campaign.ctr.toFixed(2)}%</span>
                <span>LP {fmtInt(campaign.lpViews)}</span>
                <span>Leads {fmtInt(campaign.leads)}</span>
              </div>
            </div>
          );
        }) : (
          <EmptyState
            title="Sem campanhas para este projeto"
            description="A tela continua ativa e troca de projeto automaticamente."
            isTV={isTV}
          />
        )}
      </div>
    </Panel>
  );
}
