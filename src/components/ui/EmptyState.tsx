'use client';

import React from 'react';
import { TV } from '@/lib/tv-scale';
import { cn } from '@/lib/utils';

interface EmptyStateProps {
  title: string;
  description?: string;
  isTV?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export function EmptyState({ title, description, isTV = false, className, style }: EmptyStateProps) {
  return (
    <div
      className={cn(className)}
      style={{
        minHeight: 0,
        flex: 1,
        display: 'grid',
        placeItems: 'center',
        border: '1px dashed var(--line-2)',
        borderRadius: 'var(--radius-md)',
        background: 'color-mix(in oklab, var(--bg-2) 62%, transparent)',
        color: 'var(--ink-2)',
        textAlign: 'center',
        padding: TV.md(isTV),
        ...style,
      }}
    >
      <div>
        <div
          style={{
            color: 'var(--ink-0)',
            fontSize: `${TV.title(isTV)}rem`,
            fontWeight: 800,
            marginBottom: description ? TV.xs(isTV) : 0,
          }}
        >
          {title}
        </div>
        {description && (
          <div style={{ fontSize: `${TV.dataLabel(isTV)}rem`, fontFamily: 'var(--font-mono)' }}>
            {description}
          </div>
        )}
      </div>
    </div>
  );
}

export default EmptyState;
