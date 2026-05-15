'use client';

import React from 'react';
import { TV } from '@/lib/tv-scale';
import { useTV } from '@/contexts/TVContext';

interface TVTableProps {
  headers: string[];
  rows: (string | number | React.ReactNode)[][];
  title?: string;
  className?: string;
  striped?: boolean;
  hoverable?: boolean;
}

/**
 * TV Table Component
 * 
 * Standardized table with responsive TV scaling
 * Automatically scales fonts and spacing for large displays
 * 
 * Props:
 *   headers: Array of column header strings
 *   rows: 2D array of row data
 *   title: Optional table title
 *   className: Additional CSS classes
 *   striped: Enable alternating row colors (default: true)
 *   hoverable: Enable hover effects (default: true)
 * 
 * Usage:
 *   <TVTable
 *     headers={['Name', 'Sales', 'Conversion']}
 *     rows={[
 *       ['John', '245', '12.5%'],
 *       ['Jane', '189', '14.2%'],
 *     ]}
 *     title="Sales by Rep"
 *   />
 */

export function TVTable({
  headers,
  rows,
  title,
  className = '',
  striped = true,
  hoverable = true,
}: TVTableProps) {
  const { isTV } = useTV();

  const headerSize = TV.tableHeaderSize(isTV);
  const cellSize = TV.tableCellSize(isTV);
  const rowPadding = TV.tableRowPadding(isTV);
  const headerPadding = TV.tableHeaderPadding(isTV);
  const md = TV.md(isTV);

  return (
    <div className={`dashboard-surface flex flex-col overflow-x-auto ${className}`}>
      {/* Title */}
      {title && (
        <div style={{ padding: `${md}px ${md}px ${0}px ${md}px`, marginBottom: `${md}px` }}>
          <h3
            style={{
              fontSize: `${TV.title(isTV)}rem`,
              fontWeight: 700,
              color: 'var(--color-text-primary)',
            }}
          >
            {title}
          </h3>
        </div>
      )}

      {/* Table */}
      <table
        className="dashboard-table"
        style={{
          fontSize: `${cellSize}rem`,
          minWidth: title ? 'auto' : '100%',
        }}
      >
        {/* Headers */}
        <thead>
          <tr>
            {headers.map((header, idx) => (
              <th
                key={idx}
                style={{
                  padding: `${headerPadding}px`,
                  fontSize: `${headerSize}rem`,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  borderBottom: '1px solid var(--color-border)',
                  color: 'var(--color-text-secondary)',
                  textAlign: 'left',
                }}
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>

        {/* Rows */}
        <tbody>
          {rows.map((row, rowIdx) => (
            <tr
              key={rowIdx}
              style={{
                background:
                  striped && rowIdx % 2 === 1
                    ? 'var(--color-bg-tertiary)'
                    : 'transparent',
                transition: 'background 150ms ease-out',
              }}
              className={hoverable ? 'hover:bg-surface-hover' : ''}
            >
              {row.map((cell, cellIdx) => (
                <td
                  key={cellIdx}
                  style={{
                    padding: `${rowPadding}px`,
                    fontSize: `${cellSize}rem`,
                    borderBottom: '1px solid var(--color-border)',
                    color: 'var(--color-text-primary)',
                    textAlign: cellIdx === 0 ? 'left' : 'right',
                  }}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Empty State */}
      {rows.length === 0 && (
        <div
          style={{
            padding: `${md}px`,
            textAlign: 'center',
            color: 'var(--color-text-secondary)',
            fontSize: `${TV.subtitle(isTV)}rem`,
          }}
        >
          No data available
        </div>
      )}
    </div>
  );
}

/**
 * Advanced Table with custom cell rendering
 */
interface TVTableAdvancedProps {
  headers: {
    label: string;
    key: string;
    align?: 'left' | 'center' | 'right';
  }[];
  rows: Record<string, React.ReactNode>[];
  title?: string;
  className?: string;
  renderCell?: (value: React.ReactNode, header: string) => React.ReactNode;
}

export function TVTableAdvanced({
  headers,
  rows,
  title,
  className = '',
  renderCell,
}: TVTableAdvancedProps) {
  const { isTV } = useTV();

  const headerSize = TV.tableHeaderSize(isTV);
  const cellSize = TV.tableCellSize(isTV);
  const rowPadding = TV.tableRowPadding(isTV);
  const headerPadding = TV.tableHeaderPadding(isTV);
  const md = TV.md(isTV);

  return (
    <div className={`dashboard-surface flex flex-col overflow-x-auto ${className}`}>
      {title && (
        <div style={{ padding: `${md}px`, marginBottom: `${md}px` }}>
          <h3
            style={{
              fontSize: `${TV.title(isTV)}rem`,
              fontWeight: 700,
              color: 'var(--color-text-primary)',
            }}
          >
            {title}
          </h3>
        </div>
      )}

      <table
        className="dashboard-table"
        style={{ fontSize: `${cellSize}rem` }}
      >
        <thead>
          <tr>
            {headers.map((header) => (
              <th
                key={header.key}
                style={{
                  padding: `${headerPadding}px`,
                  fontSize: `${headerSize}rem`,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  borderBottom: '1px solid var(--color-border)',
                  color: 'var(--color-text-secondary)',
                  textAlign: header.align || 'left',
                }}
              >
                {header.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIdx) => (
            <tr
              key={rowIdx}
              style={{
                background:
                  rowIdx % 2 === 1
                    ? 'var(--color-bg-tertiary)'
                    : 'transparent',
              }}
            >
              {headers.map((header) => (
                <td
                  key={header.key}
                  style={{
                    padding: `${rowPadding}px`,
                    fontSize: `${cellSize}rem`,
                    borderBottom: '1px solid var(--color-border)',
                    color: 'var(--color-text-primary)',
                    textAlign: header.align || 'left',
                  }}
                >
                  {renderCell
                    ? renderCell(row[header.key], header.label)
                    : row[header.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default TVTable;
