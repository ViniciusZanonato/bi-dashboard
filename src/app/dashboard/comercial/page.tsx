'use client'
import dynamic from 'next/dynamic'

const ComercialDashboard = dynamic(
  () => import('./ComercialDashboard').then(m => ({ default: m.ComercialDashboard })),
  { ssr: false }
)

export default function ComercialPage() {
  return <ComercialDashboard />
}
