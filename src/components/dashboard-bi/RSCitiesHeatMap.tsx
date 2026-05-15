'use client';

import React, { useMemo } from 'react';
import dynamic from 'next/dynamic';
import { getCityCoords } from '@/lib/geo/brazilianCities';
import { CityCount } from '@/types/dashboard';

const LeafletMapInner = dynamic(() => import('@/components/dashboard/LeafletMapInner'), {
  ssr: false,
  loading: () => <div className="h-full w-full" style={{ background: 'var(--bg-2)' }} />,
});

interface CityHeatRow {
  city: string;
  leads: number;
  sales: number;
  conversion: number;
}

interface RSCitiesHeatMapProps {
  cities: CityHeatRow[];
  heightClass?: string;
}

export const RSCitiesHeatMap: React.FC<RSCitiesHeatMapProps> = ({ cities, heightClass = 'h-[320px]' }) => {
  const rows = useMemo(
    () => cities.filter((row) => row.city && row.city !== 'Não informado'),
    [cities]
  );

  const mapCities = useMemo<CityCount[]>(
    () => rows.map((row) => ({
      city: row.city,
      count: row.leads,
      conversions: row.sales,
    })),
    [rows]
  );

  const mappedCount = useMemo(
    () => mapCities.filter((row) => getCityCoords(row.city)).length,
    [mapCities]
  );

  if (!rows.length) {
    return <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem cidades para mapear no período.</p>;
  }

  return (
    <div className="space-y-2">
      <div className={heightClass} style={{ minHeight: '360px' }}>
        <LeafletMapInner
          cities={mapCities}
          fillContainer
          focusRioGrandeDoSul
          hideLegend={false}
          scrollWheelZoom
          zoom={7}
        />
      </div>
      <p className="text-xs" style={{ color: 'var(--ink-3)' }}>
        Mostrando {mappedCount} de {rows.length} cidades com coordenadas
      </p>
    </div>
  );
};
