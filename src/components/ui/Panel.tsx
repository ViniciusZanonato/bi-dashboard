'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { TV } from '@/lib/tv-scale';

interface PanelProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'section' | 'div' | 'article' | 'aside';
  isTV?: boolean;
  padding?: 'none' | 'sm' | 'md';
  layout?: 'block' | 'flex' | 'grid';
}

const paddingBySize = {
  none: () => 0,
  sm: (isTV: boolean) => TV.sm(isTV),
  md: (isTV: boolean) => (isTV ? Math.round(TV.md(isTV) * 0.86) : TV.md(isTV)),
};

export function Panel({
  as: Component = 'section',
  isTV = false,
  padding = 'md',
  layout = 'block',
  className,
  style,
  ...props
}: PanelProps) {
  return (
    <Component
      className={cn('panel', className)}
      style={{
        padding: paddingBySize[padding](isTV),
        minHeight: 0,
        borderRadius: 'var(--radius-lg)',
        ...(layout !== 'block' ? { display: layout } : null),
        ...style,
      }}
      {...props}
    />
  );
}

interface PanelHeadingProps {
  eyebrow?: string;
  title: string;
  isTV?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export function PanelHeading({ eyebrow, title, isTV = false, className, style }: PanelHeadingProps) {
  return (
    <div className={className} style={style}>
      {eyebrow && (
        <div
          style={{
            fontSize: `${TV.eyebrow(isTV)}rem`,
            textTransform: 'uppercase',
            letterSpacing: '0.12em',
            color: 'var(--ink-2)',
            fontFamily: 'var(--font-mono)',
            fontWeight: 700,
          }}
        >
          {eyebrow}
        </div>
      )}
      <h3
        style={{
          margin: 0,
          marginTop: eyebrow ? Math.max(2, Math.round(TV.xs(isTV) * 0.7)) : 0,
          color: 'var(--brand)',
          fontSize: `${TV.subtitle(isTV) * (isTV ? 0.96 : 1)}rem`,
          fontWeight: 800,
        }}
      >
        {title}
      </h3>
    </div>
  );
}

export default Panel;
