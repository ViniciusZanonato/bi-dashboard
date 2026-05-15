'use client';

import React from 'react';
import { RefreshCw } from 'lucide-react';

interface DashboardHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumb?: string;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  actions?: React.ReactNode;
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  title,
  subtitle,
  breadcrumb,
  onRefresh,
  isRefreshing,
  actions,
}) => {
  return (
    <div className="page-topbar">
      <div className="topbar-title-block">
        {breadcrumb && <div className="breadcrumb">{breadcrumb}</div>}
        <h1>{title}</h1>
        {subtitle && (
          <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 4, lineHeight: 1.35 }}>{subtitle}</div>
        )}
      </div>

      <div className="topbar-actions">
        {actions}

        {onRefresh && (
          <button
            className="btn"
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-busy={isRefreshing ? 'true' : undefined}
            style={{ gap: 6, minWidth: 108, justifyContent: 'center' }}
          >
            <RefreshCw
              size={13}
              style={{ animation: isRefreshing ? 'spin 0.8s linear infinite' : 'none' }}
            />
            Sincronizar
          </button>
        )}
      </div>
    </div>
  );
};
