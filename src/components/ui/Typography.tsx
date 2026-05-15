'use client';

import React from 'react';
import { TV } from '@/lib/tv-scale';
import { useTV } from '@/contexts/TVContext';

/**
 * Semantic Typography Components
 * 
 * Use these instead of hardcoding font sizes
 * Each component automatically scales for TV mode
 */

interface TypographyProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  as?: 'div' | 'span' | 'p' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
}

// ============================================
// EYEBROW - Small uppercase labels
// ============================================
export function Eyebrow({ children, className = '', style, as: Component = 'div' }: TypographyProps) {
  const { isTV } = useTV();
  const fontSize = TV.eyebrow(isTV);

  return React.createElement(
    Component,
    {
      className: `dashboard-eyebrow ${className}`,
      style: {
        fontSize: `${fontSize}rem`,
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.2em',
        color: 'var(--color-text-secondary)',
        ...style,
      },
    },
    children
  );
}

// ============================================
// DATA LABEL - Medium labels above values
// ============================================
export function DataLabel({ children, className = '', style, as: Component = 'div' }: TypographyProps) {
  const { isTV } = useTV();
  const fontSize = TV.dataLabel(isTV);

  return React.createElement(
    Component,
    {
      className: `${className}`,
      style: {
        fontSize: `${fontSize}rem`,
        fontWeight: 600,
        letterSpacing: '0.12em',
        color: 'var(--color-text-secondary)',
        ...style,
      },
    },
    children
  );
}

// ============================================
// BODY - Regular text
// ============================================
export function Body({ children, className = '', style, as: Component = 'p' }: TypographyProps) {
  const { isTV } = useTV();
  const fontSize = TV.body(isTV);

  return React.createElement(
    Component,
    {
      className: `${className}`,
      style: {
        fontSize: `${fontSize}rem`,
        fontWeight: 400,
        lineHeight: 1.5,
        color: 'var(--color-text-primary)',
        ...style,
      },
    },
    children
  );
}

// ============================================
// SUBTITLE - Secondary text
// ============================================
export function Subtitle({ children, className = '', style, as: Component = 'div' }: TypographyProps) {
  const { isTV } = useTV();
  const fontSize = TV.subtitle(isTV);

  return React.createElement(
    Component,
    {
      className: `${className}`,
      style: {
        fontSize: `${fontSize}rem`,
        fontWeight: 500,
        color: 'var(--color-text-secondary)',
        ...style,
      },
    },
    children
  );
}

// ============================================
// TITLE - Section headers
// ============================================
export function Title({ children, className = '', style, as: Component = 'h2' }: TypographyProps) {
  const { isTV } = useTV();
  const fontSize = TV.title(isTV);

  return React.createElement(
    Component,
    {
      className: `${className}`,
      style: {
        fontSize: `${fontSize}rem`,
        fontWeight: 700,
        letterSpacing: '-0.01em',
        color: 'var(--color-text-primary)',
        ...style,
      },
    },
    children
  );
}

// ============================================
// HEADLINE - Page titles
// ============================================
export function Headline({ children, className = '', style, as: Component = 'h1' }: TypographyProps) {
  const { isTV } = useTV();
  const fontSize = TV.headline(isTV);

  return React.createElement(
    Component,
    {
      className: `dashboard-title ${className}`,
      style: {
        fontSize: `${fontSize}rem`,
        fontWeight: 800,
        letterSpacing: '-0.01em',
        color: 'var(--color-text-primary)',
        ...style,
      },
    },
    children
  );
}

// ============================================
// DATA VALUE - Large KPI numbers
// ============================================
export function DataValue({ children, className = '', style, as: Component = 'span' }: TypographyProps) {
  const { isTV } = useTV();
  const fontSize = TV.dataValue(isTV);

  return React.createElement(
    Component,
    {
      className: `dashboard-data-value ${className}`,
      style: {
        fontSize: `${fontSize}rem`,
        fontWeight: 800,
        fontVariantNumeric: 'tabular-nums',
        lineHeight: 1.05,
        letterSpacing: '-0.02em',
        color: 'var(--color-text-primary)',
        fontFamily: 'var(--font-mono)',
        ...style,
      },
    },
    children
  );
}

/**
 * Usage Examples:
 * 
 * <Headline>Page Title</Headline>
 * <Title>Section Header</Title>
 * <DataLabel>Leads</DataLabel>
 * <DataValue>245</DataValue>
 * <Body>Regular text content</Body>
 * <Subtitle>Secondary information</Subtitle>
 * <Eyebrow>METRIC CATEGORY</Eyebrow>
 */
