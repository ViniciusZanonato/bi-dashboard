'use client';

import React, { useEffect, useState } from 'react';
import { TV } from '@/lib/tv-scale';
import { MarketingProject, projectInitials } from '@/lib/marketing/projects';
import { Panel } from '@/components/ui/Panel';

interface ProjectBrandCardProps {
  project: MarketingProject;
  isTV: boolean;
  leadCount: number;
  metaRowCount: number;
  countLabel?: string;
}

function parseDateEnd(value?: string) {
  if (!value) return null;
  const parsed = new Date(`${value}T23:59:59`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getCountdownParts(dateEnd?: string) {
  const end = parseDateEnd(dateEnd);
  if (!end) return { prefix: 'Meta', value: 'sem data', suffix: '', tone: 'muted' as const };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.ceil((end.getTime() - today.getTime()) / 86400_000);
  if (diff < 0) return { prefix: 'Prazo', value: 'encerrado', suffix: '', tone: 'warn' as const };
  if (diff === 0) return { prefix: 'Meta', value: 'hoje', suffix: '', tone: 'urgent' as const };
  return { prefix: 'Faltam', value: String(diff), suffix: diff === 1 ? 'dia' : 'dias', tone: 'normal' as const };
}

export function ProjectBrandCard({ project, isTV, leadCount, metaRowCount, countLabel = 'leads' }: ProjectBrandCardProps) {
  const [hasImageError, setHasImageError] = useState(false);
  const initials = projectInitials(project.name);

  useEffect(() => {
    setHasImageError(false);
  }, [project.id, project.logoSrc]);

  const logoSrc = `${project.logoSrc}${project.logoSrc.includes('?') ? '&' : '?'}v=20260510`;
  const goalLeads = Math.max(0, Math.floor(project.goalLeads || 0));
  const progress = goalLeads > 0 ? Math.min(100, (leadCount / goalLeads) * 100) : 0;
  const progressLabel = goalLeads > 0 ? `${leadCount} / ${goalLeads} ${countLabel}` : `${leadCount} ${countLabel}`;
  const countdown = getCountdownParts(project.dateEnd);

  return (
    <Panel
      isTV={isTV}
      padding="sm"
      layout="grid"
      style={{
        height: '100%',
        gridTemplateColumns: 'minmax(0, 0.56fr) minmax(260px, 0.44fr)',
        gap: TV.sm(isTV),
      }}
    >
      <div
        style={{
          display: 'grid',
          placeItems: 'center',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-md)',
          background: hasImageError ? 'var(--bg-3)' : '#fff',
          height: '100%',
          minHeight: 0,
          overflow: 'hidden',
          padding: TV.v(12, 28, isTV),
        }}
      >
        {!hasImageError ? (
          <div
            role="img"
            aria-label={project.name}
            style={{
              width: '100%',
              height: '100%',
              backgroundImage: `url("${logoSrc}")`,
              backgroundPosition: 'center',
              backgroundRepeat: 'no-repeat',
              backgroundSize: 'contain',
            }}
          />
        ) : (
          <div style={{ textAlign: 'center', padding: TV.md(isTV) }}>
            <div
              style={{
                fontSize: `${TV.dataValue(isTV)}rem`,
                fontWeight: 800,
                color: 'var(--brand)',
                fontFamily: 'var(--font-mono)',
                lineHeight: 1,
              }}
            >
              {initials}
            </div>
          </div>
        )}
      </div>

      <div
        style={{
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          gap: TV.sm(isTV),
          textAlign: 'center',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: TV.xs(isTV),
            color: countdown.tone === 'warn' ? 'var(--warn)' : countdown.tone === 'urgent' ? 'var(--pos)' : 'var(--brand)',
            fontFamily: 'var(--font-mono)',
            lineHeight: 1,
            width: '100%',
            minHeight: TV.v(130, 260, isTV),
          }}
        >
          <span
            style={{
              fontSize: `${TV.v(0.9, 1.55, isTV)}rem`,
              color: 'var(--ink-2)',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.12em',
            }}
          >
            {countdown.prefix}
          </span>
          <span
            style={{
            fontSize: `${TV.v(4.2, 8.4, isTV)}rem`,
            fontWeight: 900,
            letterSpacing: 0,
            overflowWrap: 'anywhere',
            textAlign: 'center',
          }}
          >
            {countdown.value}
          </span>
          {countdown.suffix ? (
            <span
              style={{
                fontSize: `${TV.v(1.25, 2.3, isTV)}rem`,
                fontWeight: 900,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              {countdown.suffix}
            </span>
          ) : null}
        </div>

        <div
          style={{
            flexDirection: 'column',
            display: 'flex',
            gap: TV.sm(isTV),
            color: 'var(--ink-2)',
            fontFamily: 'var(--font-mono)',
            fontSize: `${TV.eyebrow(isTV)}rem`,
            width: '100%',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: TV.xs(isTV), marginBottom: TV.xs(isTV) }}>
              <span>{progressLabel}</span>
              <span style={{ color: 'var(--brand)', fontWeight: 800 }}>{goalLeads > 0 ? `${progress.toFixed(0)}%` : 'sem meta'}</span>
            </div>
            <div style={{ height: TV.v(8, 16, isTV), borderRadius: 999, overflow: 'hidden', border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
              <div
                style={{
                  height: '100%',
                  width: `${goalLeads > 0 ? Math.max(3, progress) : 0}%`,
                  borderRadius: 999,
                  background: progress >= 100 ? 'var(--pos)' : 'var(--brand)',
                  transition: 'width 0.4s ease',
                }}
              />
            </div>
          </div>
          <span style={{ color: 'var(--ink-3)' }}>{metaRowCount} linhas Meta mapeadas</span>
        </div>
      </div>
    </Panel>
  );
}
