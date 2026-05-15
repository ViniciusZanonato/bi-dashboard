'use client';

import React from 'react';
import { AlertCircle, Inbox, Loader2 } from 'lucide-react';

interface DashboardStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
}

export function DashboardEmptyState({ title, description, action, compact = false }: DashboardStateProps) {
  return (
    <div className="dashboard-state" data-density={compact ? 'compact' : 'default'}>
      <Inbox size={compact ? 16 : 20} aria-hidden="true" />
      <div>
        <p className="dashboard-state-title">{title}</p>
        {description && <p className="dashboard-state-description">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function DashboardErrorState({ title, description, action, compact = false }: DashboardStateProps) {
  return (
    <div className="dashboard-state dashboard-state-error" data-density={compact ? 'compact' : 'default'}>
      <AlertCircle size={compact ? 16 : 20} aria-hidden="true" />
      <div>
        <p className="dashboard-state-title">{title}</p>
        {description && <p className="dashboard-state-description">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function DashboardLoadingState({
  title = 'Carregando dados',
  description,
  compact = false,
}: Partial<DashboardStateProps>) {
  return (
    <div className="dashboard-state" data-density={compact ? 'compact' : 'default'}>
      <Loader2 size={compact ? 16 : 20} className="dashboard-state-spinner" aria-hidden="true" />
      <div>
        <p className="dashboard-state-title">{title}</p>
        {description && <p className="dashboard-state-description">{description}</p>}
      </div>
    </div>
  );
}
