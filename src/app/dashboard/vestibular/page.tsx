'use client'

import dynamic from 'next/dynamic'

const VestibularDashboard = dynamic(() => import('./VestibularDashboard').then(m => ({ default: m.VestibularDashboard })), { ssr: false })

export default function VestibularPage() {
  return <VestibularDashboard />
}
