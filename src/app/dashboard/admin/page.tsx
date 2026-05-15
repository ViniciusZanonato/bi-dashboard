'use client';

import dynamic from 'next/dynamic'
import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'

const AndreDashboard = dynamic(() => import('./AndreDashboard').then(m => ({ default: m.AndreDashboard })), { ssr: false })

type AdminTab = 'hub' | 'membros' | 'config'

export default function AdminDashboardPage() {
  const { user, isLoading } = useAuth()
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<AdminTab>('hub')

  useEffect(() => {
    if (!isLoading && user && !user.canManageUsers) {
      router.replace('/dashboard')
    }
  }, [isLoading, user, router])

  if (isLoading || !user?.canManageUsers) return null

  return (
    <div className="flex-1 min-h-0 flex" style={{ background: 'var(--bg-0)' }}>
      <aside className="w-64 p-5 flex flex-col gap-2" style={{ borderRight: '1px solid var(--line)', background: 'var(--bg-1)' }}>
        <div className="mb-6 px-2">
          <p className="chip-label mb-1">{process.env.NEXT_PUBLIC_ORG_NAME ?? 'BI Dashboard'}</p>
          <h2 className="text-2xl font-semibold" style={{ color: 'var(--ink-0)' }}>Admin</h2>
          <p className="text-[10px] uppercase tracking-[0.18em] mt-1" style={{ color: 'var(--ink-3)' }}>Central de gestão</p>
        </div>

        <button
          onClick={() => setActiveTab('hub')}
          className="text-left px-4 py-3 rounded-xl text-xs uppercase tracking-wider font-bold transition-all"
          style={activeTab === 'hub'
            ? { background: 'var(--brand)', color: 'var(--brand-ink)' }
            : { color: 'var(--ink-2)' }
          }
        >
          Dashboard Espelho
        </button>
        <button
          onClick={() => router.push('/dashboard/config')}
          className="text-left px-4 py-3 rounded-xl text-xs uppercase tracking-wider font-bold transition-all"
          style={{ color: 'var(--ink-2)' }}
        >
          Gestão de Membros →
        </button>
        <button
          onClick={() => router.push('/dashboard/config')}
          className="text-left px-4 py-3 rounded-xl text-xs uppercase tracking-wider font-bold transition-all"
          style={{ color: 'var(--ink-2)' }}
        >
          Configurações →
        </button>
      </aside>

      <main className="flex-1 min-h-0">
        {activeTab === 'hub' && (
          <AndreDashboard
            headerTitle="Admin — Central"
            headerSubtitle="Espelho completo: Consolidado, Extensão e Vestibular"
          />
        )}

        {activeTab !== 'hub' && null}
      </main>
    </div>
  )
}
