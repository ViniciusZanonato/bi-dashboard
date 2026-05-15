'use client'

import dynamic from 'next/dynamic'

const ExtensaoDashboard = dynamic(() => import('./ExtensaoDashboard').then(m => ({ default: m.ExtensaoDashboard })), { ssr: false })

export default function ExtensaoPage() {
  return <ExtensaoDashboard />
}
