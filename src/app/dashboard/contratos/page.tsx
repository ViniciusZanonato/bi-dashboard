'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle, CheckCircle2, ChevronLeft, ChevronRight,
  ExternalLink, FileText, Loader2, Paperclip, Plus, RotateCcw, Search,
} from 'lucide-react';
import { PipefyClient, PHASES, PIPES } from '@/lib/pipefy/client';
import { getSupabaseClient } from '@/lib/supabase/client';
import { DASHBOARD_REALTIME_CHANNEL } from '@/lib/realtime/dashboard-events';
import { useAuth } from '@/contexts/AuthContext';
import { ContractPushControl } from '@/components/notifications/ContractPushControl';

// Animation keyframes
const animationStyles = `
  @keyframes slideIn {
    from { transform: translateX(400px); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
  }
`;

// Add global styles
if (typeof document !== 'undefined') {
  const styleId = 'contracts-dashboard-animations';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = animationStyles;
    document.head.appendChild(style);
  }
}

// ─── Types ────────────────────────────────────────────────────────────────────

type PField = {
  name?: string;
  value?: unknown;
  report_value?: unknown;
  array_value?: unknown;
  phase_field?: { id?: string; label?: string };
};

type PhaseHistory = {
  phase: { id?: string; name?: string };
  firstTimeIn?: string;
  lastTimeOut?: string;
  duration?: number;
};

type PCard = {
  id: string;
  title?: string;
  url?: string;
  current_phase?: { id?: string; name?: string };
  assignees?: { name?: string }[];
  fields?: PField[];
  phases_history?: PhaseHistory[];
};

type QCard = {
  id: string;
  title?: string;
  assignees?: { name?: string }[];
  updated_at?: string;
  fields?: PField[];
  _phaseId?: string;
};

interface PhaseCardsDetailedResponse {
  phase?: {
    cards?: {
      edges?: Array<{ node: QCard }>;
    };
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const fv = (fields: PField[] | undefined, id: string): string => {
  const f = fields?.find(x => x.phase_field?.id === id);
  if (!f) return '';
  const raw = f.array_value ?? f.report_value ?? f.value;
  if (Array.isArray(raw)) return raw.map(i => String(i || '').trim()).filter(Boolean).join(', ');
  return String(raw || '').trim();
};

const fvAny = (fields: PField[] | undefined, ...ids: string[]): string => {
  for (const id of ids) { const v = fv(fields, id); if (v) return v; }
  return '';
};

const formatDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';

const formatDuration = (s?: number) => {
  if (!s) return '—';
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
};

const timeAgo = (iso: string): string => {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'agora';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
};

const getInitials = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

// ─── Constants ────────────────────────────────────────────────────────────────

const PHASES_INSCRICAO = [PHASES.CLOSER_GERAL.INSCRICAO_REALIZADA];
const PHASES_POS_CONFIRMOU = [
  PHASES.CLOSER_GERAL.BOLETO_LINK_ENVIADO,
  PHASES.CLOSER_GERAL.CONTRATO_ASSINADO,
  PHASES.CLOSER_GERAL.FINANCEIRO_REALIZADO,
  PHASES.CLOSER_GERAL.GANHO,
];
const CONTRACT_PHASES = [...PHASES_INSCRICAO, ...PHASES_POS_CONFIRMOU];
const CLOSER_PIPE_URL = `https://app.pipefy.com/pipes/${PIPES.CLOSER_GERAL}`;

const CLOSER_PHASES: { id: string; label: string }[] = [
  { id: PHASES.CLOSER_GERAL.REUNIAO_AGENDADA,       label: 'Reunião Agendada' },
  { id: PHASES.CLOSER_GERAL.NOSHOW,                 label: 'No Show' },
  { id: PHASES.CLOSER_GERAL.REUNIAO_REALIZADA,      label: 'Reunião Realizada' },
  { id: PHASES.CLOSER_GERAL.EM_ATENCAO,             label: 'Em Atenção' },
  { id: PHASES.CLOSER_GERAL.EM_NEGOCIACAO,          label: 'Em Negociação' },
  { id: PHASES.CLOSER_GERAL.CONFIRMOU_PARTICIPACAO, label: 'Confirmou' },
  { id: PHASES.CLOSER_GERAL.INSCRICAO_REALIZADA,    label: 'Inscrição' },
  { id: PHASES.CLOSER_GERAL.CONTRATO_ASSINADO,      label: 'Contrato Assinado' },
  { id: PHASES.CLOSER_GERAL.FINANCEIRO_REALIZADO,   label: 'Financeiro' },
  { id: PHASES.CLOSER_GERAL.BOLETO_LINK_ENVIADO,    label: 'Boleto/Link' },
  { id: PHASES.CLOSER_GERAL.GANHO,                  label: 'Ganho' },
  { id: PHASES.CLOSER_GERAL.PERDIDO,                label: 'Perdido' },
];

const PIPELINE_FLOW = [
  'Ag. Reunião', 'Realizada', 'Em Neg.', 'Confirmou', 'Boleto/Link', 'Contrato', 'Financeiro', 'Ganho',
];

const PHASE_COLOR: Record<string, { bg: string; text: string; border: string }> = {
  [PHASES.CLOSER_GERAL.GANHO]:                  { bg: 'rgba(46,184,114,0.15)',  text: '#6ee7b7', border: 'rgba(46,184,114,0.3)' },
  [PHASES.CLOSER_GERAL.PERDIDO]:                { bg: 'rgba(239,68,68,0.12)',   text: '#fca5a5', border: 'rgba(239,68,68,0.25)' },
  [PHASES.CLOSER_GERAL.BOLETO_LINK_ENVIADO]:    { bg: 'rgba(234,179,8,0.12)',   text: '#fde047', border: 'rgba(234,179,8,0.25)' },
  [PHASES.CLOSER_GERAL.CONTRATO_ASSINADO]:      { bg: 'rgba(59,130,246,0.12)',  text: '#93c5fd', border: 'rgba(59,130,246,0.25)' },
  [PHASES.CLOSER_GERAL.FINANCEIRO_REALIZADO]:   { bg: 'rgba(59,130,246,0.12)',  text: '#93c5fd', border: 'rgba(59,130,246,0.25)' },
  [PHASES.CLOSER_GERAL.EM_NEGOCIACAO]:          { bg: 'rgba(249,115,22,0.12)',  text: '#fdba74', border: 'rgba(249,115,22,0.25)' },
  [PHASES.CLOSER_GERAL.CONFIRMOU_PARTICIPACAO]: { bg: 'rgba(168,85,247,0.12)',  text: '#d8b4fe', border: 'rgba(168,85,247,0.25)' },
};
const defaultPhaseColor = { bg: 'var(--bg-3)', text: 'var(--ink-1)', border: 'var(--line-2)' };
const phaseColor = (id?: string) => (id ? PHASE_COLOR[id] ?? defaultPhaseColor : defaultPhaseColor);

const S = {
  card:    { border: '1px solid var(--line)',  background: 'var(--bg-2)' } as React.CSSProperties,
  input:   { background: 'var(--bg-2)', border: '1px solid var(--line-2)', color: 'var(--ink-0)' } as React.CSSProperties,
  select:  { background: 'var(--bg-2)', border: '1px solid var(--line-2)', color: 'var(--ink-1)' } as React.CSSProperties,
  label:   { color: 'var(--ink-3)' } as React.CSSProperties,
  muted:   { color: 'var(--ink-2)' } as React.CSSProperties,
  gold:    { color: 'var(--ink-2)' } as React.CSSProperties,
  success: { background: 'oklch(0.72 0.13 150 / 0.1)', border: '1px solid oklch(0.72 0.13 150 / 0.25)', color: 'var(--pos)' } as React.CSSProperties,
  danger:  { background: 'oklch(0.65 0.18 25 / 0.08)', border: '1px solid oklch(0.65 0.18 25 / 0.2)', color: 'var(--neg)' } as React.CSSProperties,
};

// ─── Sub-components ───────────────────────────────────────────────────────────

const PhaseBadge: React.FC<{ phaseId?: string; label?: string; small?: boolean }> = ({ phaseId, label, small }) => {
  const c = phaseColor(phaseId);
  return (
    <span
      style={{
        borderRadius: 8, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em',
        padding: small ? '2px 6px' : '4px 10px', fontSize: small ? 9 : 10,
        background: c.bg, color: c.text, border: `1px solid ${c.border}`,
      }}>
      {label || '—'}
    </span>
  );
};

const DataRow: React.FC<{ label: string; value: string; link?: boolean }> = ({ label, value, link }) => (
  <div style={{ padding: '10px 12px', borderRadius: 12, ...S.card }}>
    <p style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 4, ...S.gold }}>{label}</p>
    {link && value ? (
      <a href={value} target="_blank" rel="noopener noreferrer"
        style={{ fontSize: 12, color: '#93c5fd', textDecoration: 'underline', wordBreak: 'break-all' }}>{value}</a>
    ) : (
      <p style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--ink-0)' }}>{value || '—'}</p>
    )}
  </div>
);

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, marginTop: 16 }}>
    <div style={{ height: 1, flex: 1, background: 'var(--line)' }} />
    <p style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.2em', color: 'var(--brand)' }}>{children}</p>
    <div style={{ height: 1, flex: 1, background: 'var(--line)' }} />
  </div>
);

// ─── Main component ───────────────────────────────────────────────────────────

export default function ContratosPage() {
  const { user } = useAuth();
  const client = useMemo(() => new PipefyClient(), []);

  const [queueCards, setQueueCards]         = useState<QCard[]>([]);
  const [isLoadingQueue, setIsLoadingQueue] = useState(false);
  const [queueError, setQueueError]         = useState<string | null>(null);
  const [queueView, setQueueView]           = useState<'minha' | 'time'>('time');
  const [queueStage, setQueueStage]         = useState<'inscricao' | 'pos_confirmou'>('inscricao');
  const [workspaceSearch, setWorkspaceSearch] = useState('');
  const [selectedIdx, setSelectedIdx]       = useState(0);
  const contratoFileRef = useRef<Map<string, string>>(new Map());
  const isFirstLoad = useRef(true);
  const openedCardFromUrlRef = useRef<string | null>(null);

  const [fullFieldsOpen, setFullFieldsOpen] = useState(false);

  const [card, setCard]                   = useState<PCard | null>(null);
  const [isLoadingCard, setIsLoadingCard] = useState(false);
  const [cardError, setCardError]         = useState<string | null>(null);
  const [actionMsg, setActionMsg]         = useState<string | null>(null);
  const [actionErr, setActionErr]         = useState<string | null>(null);
  const [destPhaseId, setDestPhaseId]     = useState('');
  const [isMoving, setIsMoving]           = useState(false);
  const [quickFieldId, setQuickFieldId]   = useState('link_do_pagamento');
  const [quickFieldVal, setQuickFieldVal] = useState('');
  const [isSavingField, setIsSavingField] = useState(false);

  const [noteText, setNoteText]           = useState('');
  const [isSavingNote, setIsSavingNote]   = useState(false);
  const [noteMsg, setNoteMsg]             = useState<string | null>(null);
  
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
  const [showCourseFilter, setShowCourseFilter] = useState(false);
  
  // Notifications state
  const [notifications, setNotifications] = useState<Array<{ id: string; message: string; type: 'success' | 'info' | 'warning'; timestamp: number }>>([]);

  // Extract unique courses from cards
  const uniqueCourses = useMemo(() => {
    const courses = new Set<string>();
    queueCards.forEach(c => {
      const cursoField = c.fields?.find(f => f.name?.toLowerCase().includes('curso'));
      const curso = cursoField?.report_value || cursoField?.value;
      if (curso) {
        const cursoStr = Array.isArray(curso) ? curso.join(', ') : String(curso);
        if (cursoStr) courses.add(cursoStr);
      }
    });
    return Array.from(courses).sort();
  }, [queueCards]);

  // Initialize selected courses to all when they change
  useEffect(() => {
    if (selectedCourses.length === 0 && uniqueCourses.length > 0) {
      setSelectedCourses(uniqueCourses);
    }
  }, [uniqueCourses, selectedCourses]);

  const filteredQueue = useMemo(() => {
    const stagePhases = queueStage === 'inscricao' ? PHASES_INSCRICAO : PHASES_POS_CONFIRMOU;
    let result = queueCards.filter(c => c._phaseId && stagePhases.includes(c._phaseId));
    if (queueView === 'minha' && user?.name) {
      const me = (user.name || '').toLowerCase();
      result = result.filter(c => c.assignees?.some(a => (a.name || '').toLowerCase().includes(me)));
    }
    if (workspaceSearch.trim()) {
      const q = workspaceSearch.toLowerCase();
      result = result.filter(c => (c.title || '').toLowerCase().includes(q));
    }
    // Filter by selected courses
    if (selectedCourses.length > 0) {
      result = result.filter(c => {
        const cursoField = c.fields?.find(f => f.name?.toLowerCase().includes('curso'));
        const curso = cursoField?.report_value || cursoField?.value;
        const cursoStr = Array.isArray(curso) ? curso.join(', ') : String(curso);
        return selectedCourses.includes(cursoStr);
      });
    }
    return result;
  }, [queueCards, queueView, queueStage, workspaceSearch, user?.name, selectedCourses]);

  const editableFields = [
    { id: 'link_do_pagamento', label: 'Link do Pagamento' },
    { id: 'ra',                label: 'RA' },
    { id: 'nome_completo',     label: 'Nome Completo' },
    { id: 'email',             label: 'E-mail' },
    { id: 'cpf',               label: 'CPF' },
    { id: 'telefone_1',        label: 'Telefone' },
  ];

  const logAction = useCallback(async (action: string, cid: string, details: string) => {
    const sb = getSupabaseClient();
    if (!sb || !user?.id) return;
    try {
      await sb.from('app_logs').insert({
        user_id: user.id, action, card_id: cid, details, created_at: new Date().toISOString(),
      });
    } catch { /* non-critical */ }
  }, [user?.id]);

  // Show notification with auto-dismiss
  const showNotification = useCallback((message: string, type: 'success' | 'info' | 'warning' = 'info') => {
    const id = `notif-${Date.now()}`;
    setNotifications(prev => [...prev, { id, message, type, timestamp: Date.now() }]);
    
    // Desktop notification
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification(`${process.env.NEXT_PUBLIC_ORG_NAME ?? 'BI Dashboard'} - Contratos`, {
        body: message,
        icon: '/icon.png'
      });
    }
    
    // Auto-dismiss after 5 seconds
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id));
    }, 5000);
  }, []);

  const loadQueue = useCallback(async () => {
    if (isFirstLoad.current) setIsLoadingQueue(true);
    setQueueError(null);
    try {
      const results = await Promise.allSettled(
        CONTRACT_PHASES.map(phaseId =>
          client.fetchPhaseCardsDetailed(phaseId).then((data: PhaseCardsDetailedResponse) =>
            (data?.phase?.cards?.edges || []).map((e) => ({
              ...(e.node as QCard),
              _phaseId: phaseId,
            }))
          )
        )
      );
      const cards: QCard[] = [];
      for (const r of results) {
        if (r.status === 'fulfilled') cards.push(...r.value);
      }
      cards.sort((a, b) =>
        new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime()
      );
      setQueueCards(cards);
      if (isFirstLoad.current) setSelectedIdx(0);
    } catch (e) {
      setQueueError(e instanceof Error ? e.message : 'Erro ao carregar fila.');
    } finally {
      setIsLoadingQueue(false);
    }
  }, [client]);

  useEffect(() => { 
    void loadQueue(); 
    const timer = setInterval(() => void loadQueue(), 120000); // 2 minutos
    return () => clearInterval(timer);
  }, [loadQueue]);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const channel = supabase
      .channel(DASHBOARD_REALTIME_CHANNEL)
      .on('broadcast', { event: 'contract_change' }, () => void loadQueue())
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn(`[Realtime] Canal ${DASHBOARD_REALTIME_CHANNEL}: ${status}`);
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadQueue]);

  useEffect(() => { setSelectedIdx(0); }, [queueStage]);

  // Watcher: check for newly attached contracts and notify
  useEffect(() => {
    if (!queueCards.length) return;
    
    for (const qc of queueCards) {
      const contratoField = qc.fields?.find(x => x.phase_field?.id === 'contrato' || x.phase_field?.id === 'contrato_assinado');
      const raw = (contratoField?.array_value ?? contratoField?.report_value ?? contratoField?.value) as unknown;
      const current = Array.isArray(raw) ? (raw[0] ? String(raw[0]) : '') : String(raw || '').trim();
      const previous = contratoFileRef.current.get(qc.id) || '';
      
      // Contract was just attached AND it's not the first load
      if (current && !previous && !isFirstLoad.current) {
        showNotification(`✅ Um contrato foi anexado no lead "${qc.title}"`, 'success');
        logAction('contract_attached', qc.id, `Contract attached: ${current}`);
      }
      
      contratoFileRef.current.set(qc.id, current);
    }
    
    if (queueCards.length > 0) isFirstLoad.current = false;
  }, [queueCards, showNotification, logAction]);

  // Auto-load selected card
  useEffect(() => {
    const qc = filteredQueue[selectedIdx];
    if (qc) void fetchCard(qc.id, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIdx, filteredQueue]);

  const fetchCard = useCallback(async (id: string, switchToIdx = true) => {
    if (!id) return;
    setIsLoadingCard(true);
    setCardError(null);
    setActionMsg(null);
    setActionErr(null);
    try {
      const data = await client.fetchCard(id);
      const loaded = data?.card as PCard | undefined;
      if (!loaded) { setCardError('Card não encontrado.'); return; }
      setCard(loaded);
      setDestPhaseId('');
      setQuickFieldVal('');
      if (switchToIdx) {
        const idx = filteredQueue.findIndex(qc => qc.id === id);
        if (idx >= 0) setSelectedIdx(idx);
      }
    } catch (e) {
      setCardError(e instanceof Error ? e.message : 'Erro ao carregar card.');
    } finally {
      setIsLoadingCard(false);
    }
  }, [client, filteredQueue]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const cardId = new URLSearchParams(window.location.search).get('card')?.trim();
    if (!cardId || openedCardFromUrlRef.current === cardId) return;
    openedCardFromUrlRef.current = cardId;
    void fetchCard(cardId, true);
  }, [fetchCard]);

  const refreshCard = async () => { if (card?.id) await fetchCard(card.id, false); };

  const movePhase = async () => {
    if (!card?.id || !destPhaseId.trim()) return;
    setIsMoving(true); setActionErr(null); setActionMsg(null);
    try {
      await client.moveCardToPhase(card.id, destPhaseId.trim());
      const label = CLOSER_PHASES.find(p => p.id === destPhaseId.trim())?.label || destPhaseId;
      await logAction('move_phase', card.id, `Movido para "${label}"`);
      setActionMsg(`Card movido para "${label}".`);
      await refreshCard();
    } catch (e) { setActionErr(e instanceof Error ? e.message : 'Erro ao mover card.'); }
    finally { setIsMoving(false); }
  };

  const updateQuickField = async () => {
    if (!card?.id || !quickFieldId || !quickFieldVal.trim()) return;
    setIsSavingField(true); setActionErr(null); setActionMsg(null);
    try {
      await client.updateCardField(card.id, quickFieldId, quickFieldVal.trim());
      const label = editableFields.find(f => f.id === quickFieldId)?.label || quickFieldId;
      await logAction('update_field', card.id, `"${label}" → "${quickFieldVal.trim()}"`);
      setActionMsg(`Campo "${label}" atualizado.`);
      setQuickFieldVal('');
      await refreshCard();
    } catch (e) { setActionErr(e instanceof Error ? e.message : 'Erro ao atualizar campo.'); }
    finally { setIsSavingField(false); }
  };

  const saveNote = async () => {
    if (!card?.id || !noteText.trim()) return;
    setIsSavingNote(true); setNoteMsg(null);
    try {
      const commentText = noteText.trim();
      await client.createComment(card.id, commentText);
      await logAction('pipefy_comment', card.id, commentText);
      setNoteMsg('Comentário publicado no Pipefy.');
      setNoteText('');
      setTimeout(() => setNoteMsg(null), 3000);
    } catch (e) {
      setNoteMsg(e instanceof Error ? e.message : 'Erro ao publicar comentário no Pipefy.');
    }
    finally { setIsSavingNote(false); }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--bg-0)' }}>

      {/* TOP BAR */}
      <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '0 20px', height: 56, borderBottom: '1px solid var(--line)', background: 'var(--bg-1)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <p style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.2em', color: 'var(--ink-3)' }}>SETORES / CONTRATOS</p>
          <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink-0)' }}>Workspace operacional</p>
        </div>

        <div style={{ flex: 1 }} />

        <ContractPushControl />

        <div style={{ position: 'relative', width: 224 }}>
          <Search style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', width: 14, height: 14, color: 'var(--ink-3)', pointerEvents: 'none' }} />
          <input
            type="text"
            value={workspaceSearch}
            onChange={e => setWorkspaceSearch(e.target.value)}
            placeholder="Buscar contrato..."
            style={{ width: '100%', borderRadius: 12, padding: '8px 12px 8px 32px', fontSize: 12, outline: 'none', ...S.input }}
          />
        </div>

        <a
          href={CLOSER_PIPE_URL}
          target="_blank"
          rel="noopener noreferrer"
          title="A criação oficial do contrato acontece no Pipefy."
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 12, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', background: 'var(--brand)', color: 'var(--brand-ink)', border: '1px solid var(--brand-line)', textDecoration: 'none' }}
        >
          <Plus style={{ width: 14, height: 14 }} />
          Criar no Pipefy
        </a>

        {/* Course Filter Button */}
        <div style={{ position: 'relative' }}>
          <button 
            onClick={() => setShowCourseFilter(!showCourseFilter)}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 12, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', background: showCourseFilter ? 'var(--brand)' : 'var(--bg-3)', color: showCourseFilter ? 'var(--brand-ink)' : 'var(--ink-2)', border: `1px solid ${showCourseFilter ? 'var(--brand)' : 'var(--line)'}`, cursor: 'pointer', transition: 'all 0.15s' }}>
            Cursos ({selectedCourses.length}/{uniqueCourses.length})
          </button>
          
          {showCourseFilter && (
            <div style={{ position: 'absolute', top: '100%', right: 0, marginTop: 8, background: 'var(--bg-1)', border: '1px solid var(--line)', borderRadius: 12, padding: 8, zIndex: 1000, minWidth: 240, boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }}>
              <div style={{ maxHeight: 300, overflowY: 'auto' }}>
                {uniqueCourses.length === 0 ? (
                  <p style={{ fontSize: 12, color: 'var(--ink-3)', padding: '8px 12px' }}>Nenhum curso</p>
                ) : (
                  uniqueCourses.map(course => (
                    <label key={course} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', cursor: 'pointer', borderRadius: 8, transition: 'all 0.15s', background: selectedCourses.includes(course) ? 'var(--brand-soft)' : 'transparent' }}>
                      <input
                        type="checkbox"
                        checked={selectedCourses.includes(course)}
                        onChange={e => {
                          if (e.target.checked) {
                            setSelectedCourses(prev => [...prev, course]);
                          } else {
                            setSelectedCourses(prev => prev.filter(c => c !== course));
                          }
                        }}
                        style={{ cursor: 'pointer', width: 16, height: 16, accentColor: 'var(--brand)' }}
                      />
                      <span style={{ fontSize: 12, color: 'var(--ink-1)' }}>{course || '(Sem curso)'}</span>
                    </label>
                  ))
                )}
              </div>
              <div style={{ borderTop: '1px solid var(--line)', padding: '8px 12px', marginTop: 8, display: 'flex', gap: 8 }}>
                <button onClick={() => setSelectedCourses(uniqueCourses)} style={{ flex: 1, padding: '6px 8px', fontSize: 11, fontWeight: 600, borderRadius: 6, border: '1px solid var(--line)', background: 'var(--bg-2)', color: 'var(--ink-1)', cursor: 'pointer' }}>Todos</button>
                <button onClick={() => setSelectedCourses([])} style={{ flex: 1, padding: '6px 8px', fontSize: 11, fontWeight: 600, borderRadius: 6, border: '1px solid var(--line)', background: 'var(--bg-2)', color: 'var(--ink-1)', cursor: 'pointer' }}>Limpar</button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Notifications Toast Container */}
      <div style={{ position: 'fixed', top: 20, right: 20, zIndex: 10000, display: 'flex', flexDirection: 'column', gap: 10, pointerEvents: 'none' }}>
        {notifications.map(notif => (
          <div key={notif.id} 
            style={{ 
              pointerEvents: 'auto',
              display: 'flex', 
              alignItems: 'center', 
              gap: 12, 
              padding: '14px 16px', 
              borderRadius: 12, 
              fontSize: 13, 
              fontWeight: 600,
              boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
              animation: 'slideIn 0.3s ease-out',
              ...(notif.type === 'success' ? {
                background: '#10b981',
                color: 'white',
                border: '1px solid rgba(255,255,255,0.2)'
              } : notif.type === 'warning' ? {
                background: '#f59e0b',
                color: 'white',
                border: '1px solid rgba(255,255,255,0.2)'
              } : {
                background: 'var(--brand)',
                color: 'var(--brand-ink)',
                border: '1px solid var(--brand-line)'
              })
            }}>
            {notif.message}
          </div>
        ))}
      </div>

      {/* BODY */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>

        {/* LEFT: Queue */}
        <div style={{ display: 'flex', flexDirection: 'column', borderRight: '1px solid var(--line)', flexShrink: 0, width: 248 }}>
          <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', borderBottom: '1px solid var(--line)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <p style={{ fontSize: 12, fontWeight: 700 }}>
                <span style={{ color: 'var(--ink-0)' }}>Fila </span>
                <span style={{ color: 'var(--brand)' }}>{filteredQueue.length}</span>
              </p>
              <div style={{ display: 'inline-flex', padding: 2, borderRadius: 10, background: 'var(--bg-3)', border: '1px solid var(--line)' }}>
                {(['minha', 'time'] as const).map(v => (
                  <button key={v} onClick={() => setQueueView(v)}
                    style={{ padding: '4px 8px', fontSize: 10, borderRadius: 8, fontWeight: 600, textTransform: 'capitalize', cursor: 'pointer', border: 'none', transition: 'all 0.15s', ...(queueView === v ? { background: 'var(--brand)', color: 'var(--brand-ink)' } : { background: 'transparent', color: 'var(--ink-3)' }) }}>
                    {v === 'minha' ? 'Minha' : 'Time'}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'inline-flex', padding: 2, borderRadius: 10, width: '100%', background: 'var(--bg-3)', border: '1px solid var(--line)' }}>
              <button onClick={() => setQueueStage('inscricao')}
                style={{ flex: 1, padding: '4px 8px', fontSize: 10, borderRadius: 8, fontWeight: 600, cursor: 'pointer', border: 'none', transition: 'all 0.15s', ...(queueStage === 'inscricao' ? { background: 'var(--brand)', color: 'var(--brand-ink)' } : { background: 'transparent', color: 'var(--ink-3)' }) }}>
                Inscrição Realizada
              </button>
              <button onClick={() => setQueueStage('pos_confirmou')}
                style={{ flex: 1, padding: '4px 8px', fontSize: 10, borderRadius: 8, fontWeight: 600, cursor: 'pointer', border: 'none', transition: 'all 0.15s', ...(queueStage === 'pos_confirmou' ? { background: 'var(--brand)', color: 'var(--brand-ink)' } : { background: 'transparent', color: 'var(--ink-3)' }) }}>
                Pós-confirmou
              </button>
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
            {isLoadingQueue ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 0' }}>
                <Loader2 style={{ width: 20, height: 20, color: 'var(--brand)', animation: 'spin 0.8s linear infinite' }} />
              </div>
            ) : queueError ? (
              <div style={{ padding: 12, borderRadius: 12, fontSize: 12, display: 'flex', alignItems: 'flex-start', gap: 8, ...S.danger }}>
                <AlertCircle style={{ width: 14, height: 14, flexShrink: 0, marginTop: 2 }} />{queueError}
              </div>
            ) : filteredQueue.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 0', gap: 8, color: 'var(--ink-3)' }}>
                <Search style={{ width: 24, height: 24, opacity: 0.3 }} />
                <p style={{ fontSize: 12, textAlign: 'center', color: 'var(--ink-1)' }}>Nenhum contrato encontrado na fila atual.</p>
                <p style={{ fontSize: 11, lineHeight: 1.5, textAlign: 'center', maxWidth: 180 }}>
                  Novos contratos entram aqui depois do fluxo oficial de criação no Pipefy.
                </p>
                <a
                  href={CLOSER_PIPE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 10px', borderRadius: 10, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', background: 'var(--bg-2)', color: 'var(--ink-1)', border: '1px solid var(--line)', textDecoration: 'none' }}
                >
                  <ExternalLink style={{ width: 12, height: 12 }} />
                  Abrir Pipefy
                </a>
              </div>
            ) : filteredQueue.map((qc, i) => {
              const isSelected = card?.id === qc.id;
              const pc = phaseColor(qc._phaseId);
              const assignee = qc.assignees?.[0]?.name || '';
              const timeStr = qc.updated_at ? timeAgo(qc.updated_at) : '';
              const cursoField = qc.fields?.find(f => f.name?.toLowerCase().includes('curso'));
              const cursoRaw = cursoField?.report_value || cursoField?.value;
              const curso = Array.isArray(cursoRaw) ? cursoRaw.join(', ') : String(cursoRaw || '');
              return (
                <button key={qc.id}
                  onClick={() => { setSelectedIdx(i); void fetchCard(qc.id, false); }}
                  style={{ width: '100%', textAlign: 'left', borderRadius: 12, padding: 10, cursor: 'pointer', transition: 'all 0.15s', ...(isSelected ? { background: 'var(--brand-soft)', border: '1px solid var(--brand-line)' } : { background: 'var(--bg-2)', border: '1px solid var(--line)' }) }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 4, marginBottom: 6 }}>
                    <p style={{ fontSize: 11, fontWeight: 600, lineHeight: 1.3, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--ink-0)' }}>
                      {qc.title || 'Sem título'}
                    </p>
                    <span style={{ fontSize: 9, flexShrink: 0, marginTop: 2, color: 'var(--ink-3)' }}>{timeStr}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ padding: '2px 6px', borderRadius: 4, fontSize: 9, fontWeight: 700, textTransform: 'uppercase', background: pc.bg, color: pc.text, border: `1px solid ${pc.border}` }}>
                      {CLOSER_PHASES.find(p => p.id === qc._phaseId)?.label || '—'}
                    </span>
                    {curso && (
                      <span style={{ padding: '2px 6px', borderRadius: 4, fontSize: 9, fontWeight: 700, background: 'var(--bg-3)', color: 'var(--ink-1)', border: '1px solid var(--line-2)' }}>
                        {curso}
                      </span>
                    )}
                    {assignee && <span style={{ fontSize: 9, color: 'var(--ink-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{getInitials(assignee)}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* CENTER: Card detail */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {isLoadingCard ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <Loader2 style={{ width: 32, height: 32, color: 'var(--brand)', animation: 'spin 0.8s linear infinite' }} />
              </div>
            ) : cardError ? (
              <div style={{ margin: 20, padding: 16, borderRadius: 12, display: 'flex', alignItems: 'center', gap: 12, fontSize: 14, ...S.danger }}>
                <AlertCircle style={{ width: 16, height: 16, flexShrink: 0 }} />{cardError}
              </div>
            ) : !card ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 12, color: 'var(--ink-3)', padding: 24 }}>
                <Search style={{ width: 40, height: 40, opacity: 0.2 }} />
                <p style={{ fontSize: 14, color: 'var(--ink-1)' }}>Selecione um contrato na fila.</p>
                <p style={{ fontSize: 12, lineHeight: 1.6, textAlign: 'center', maxWidth: 360 }}>
                  Para iniciar um novo contrato, use o pipe oficial do Closer no Pipefy. O dashboard passa a operar o card depois da entrada na etapa de inscrição.
                </p>
                <a
                  href={CLOSER_PIPE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderRadius: 12, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', background: 'var(--brand)', color: 'var(--brand-ink)', border: '1px solid var(--brand-line)', textDecoration: 'none' }}
                >
                  <ExternalLink style={{ width: 14, height: 14 }} />
                  Abrir fluxo oficial no Pipefy
                </a>
              </div>
            ) : (() => {
              const f = card.fields || [];
              const curso    = fv(f, 'conex_o_de_database');
              const valor    = fv(f, 'valor_total_da_negocia_o');
              const desconto = fv(f, 'qual_a_porcentagem_de_desconto_da_negocia_o');
              const linkPgto = fv(f, 'link_do_pagamento');
              const boletoPdf = (() => {
                const raw = f.find(x => x.phase_field?.id === 'boleto')?.report_value;
                return raw ? String(raw) : '';
              })();
              const nfPdf = (() => {
                const raw = f.find(x => x.phase_field?.id === 'nota_fiscal')?.report_value;
                return raw ? String(raw) : '';
              })();
              const assigneeName = card.assignees?.[0]?.name || '—';

              return (
                <div style={{ padding: 20 }}>
                  {/* Card header */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ width: 36, height: 36, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, flexShrink: 0, background: 'var(--brand-soft)', color: 'var(--brand)', border: '1px solid var(--brand-line)' }}>
                        {getInitials(card.title || '?')}
                      </div>
                      <div>
                        <h2 style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-0)' }}>{card.title || 'Sem título'}</h2>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                          <PhaseBadge phaseId={card.current_phase?.id} label={card.current_phase?.name} small />
                          {assigneeName !== '—' && <span style={{ fontSize: 10, color: 'var(--ink-3)' }}>{assigneeName}</span>}
                          <span style={{ fontSize: 10, color: 'var(--ink-3)' }}>#{card.id}</span>
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <button onClick={() => void refreshCard()}
                        style={{ padding: 8, borderRadius: 12, border: '1px solid var(--line)', color: 'var(--ink-3)', cursor: 'pointer', background: 'transparent' }}>
                        <svg style={{ width: 14, height: 14 }} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                      </button>
                      <button
                        onClick={() => window.open(card.url || `https://app.pipefy.com/open-cards/${card.id}`, '_blank', 'noopener,noreferrer')}
                        style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 12, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: 'pointer', border: '1px solid var(--line-2)', color: 'var(--ink-2)', background: 'var(--bg-3)' }}>
                        <ExternalLink style={{ width: 12, height: 12 }} /> Pipefy
                      </button>
                    </div>
                  </div>

                  {/* Pipeline flow */}
                  <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12, overflowX: 'auto', paddingBottom: 4 }}>
                    {PIPELINE_FLOW.map((step, i) => (
                      <React.Fragment key={step}>
                        <span style={{
                          fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.06em', whiteSpace: 'nowrap', padding: '2px 6px', borderRadius: 4,
                          color: card.current_phase?.name?.toLowerCase().includes(step.toLowerCase().split(' ')[0]) ? 'var(--brand)' : 'var(--ink-3)',
                          fontWeight: card.current_phase?.name?.toLowerCase().includes(step.toLowerCase().split(' ')[0]) ? 700 : 400,
                        }}>{step}</span>
                        {i < PIPELINE_FLOW.length - 1 && <ChevronRight style={{ width: 12, height: 12, flexShrink: 0, color: 'var(--line-2)' }} />}
                      </React.Fragment>
                    ))}
                  </div>

                  {actionMsg && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 12, fontSize: 12, marginBottom: 8, ...S.success }}>
                      <CheckCircle2 style={{ width: 14, height: 14, flexShrink: 0 }} />{actionMsg}
                    </div>
                  )}
                  {actionErr && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 12, fontSize: 12, marginBottom: 8, ...S.danger }}>
                      <AlertCircle style={{ width: 14, height: 14, flexShrink: 0 }} />{actionErr}
                    </div>
                  )}

                  {/* Data panels - Reorganized & centered */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
                    {/* Left: Personal info */}
                    <div>
                      <SectionLabel>Dados do candidato</SectionLabel>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <div style={{ gridColumn: '1 / -1' }}><DataRow label="Nome completo" value={fv(f, 'nome_completo')} /></div>
                        <DataRow label="CPF" value={fv(f, 'cpf')} />
                        <DataRow label="E-mail" value={fv(f, 'email')} />
                        <DataRow label="Telefone" value={fv(f, 'telefone_1')} />
                        <DataRow label="Cidade" value={fv(f, 'cidade_atual')} />
                        <DataRow label="Estado civil" value={fv(f, 'estado_civil')} />
                        <DataRow label="Nascimento" value={fv(f, 'data_de_nascimento')} />
                        <DataRow label="RG" value={fv(f, 'rg')} />
                        <div style={{ gridColumn: '1 / -1' }}><DataRow label="Endereço" value={fv(f, 'endere_o')} /></div>
                      </div>
                    </div>

                    {/* Right: Course & Payment */}
                    <div>
                      <SectionLabel>Curso & Pagamento</SectionLabel>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <div style={{ gridColumn: '1 / -1' }}><DataRow label="Curso" value={curso} /></div>
                        <div style={{ gridColumn: '1 / -1' }}><DataRow label="RA" value={fv(f, 'ra')} /></div>
                        <DataRow label="Valor total" value={valor ? `R$ ${valor}` : ''} />
                        <DataRow label="Desconto" value={desconto ? `${desconto}%` : ''} />
                        <DataRow label="Forma pagamento" value={fvAny(f, 'condi_o_de_pagamento_1', 'forma_de_pagamento')} />
                        <DataRow label="Condição" value={fv(f, 'condi_o_de_pagamento_2')} />
                        <div style={{ gridColumn: '1 / -1' }}><DataRow label="Vencimento" value={fv(f, 'data_de_vencimento')} /></div>
                        
                        {/* Link de Pagamento - Editable */}
                        <div style={{ gridColumn: '1 / -1' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <label style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-2)' }}>Link Pagamento</label>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                              <input
                                type="text"
                                value={quickFieldVal}
                                onChange={e => setQuickFieldVal(e.target.value)}
                                placeholder="Colar link de pagamento..."
                                style={{ flex: 1, padding: '8px 10px', borderRadius: 8, fontSize: 12, outline: 'none', border: '1px solid var(--line)', background: 'var(--bg-2)', color: 'var(--ink-0)' }}
                              />
                              <button
                                onClick={async () => {
                                  if (!quickFieldVal.trim()) return;
                                  setIsSavingField(true);
                                  try {
                                    await client.updateCardField(card.id, 'link_do_pagamento', quickFieldVal);
                                    setActionMsg('✅ Link de pagamento salvo!');
                                    await logAction('update_payment_link', card.id, quickFieldVal);
                                    setTimeout(() => { void refreshCard(); }, 500);
                                  } catch (e) {
                                    setActionErr(e instanceof Error ? e.message : 'Erro ao salvar');
                                  } finally {
                                    setIsSavingField(false);
                                  }
                                }}
                                disabled={isSavingField || !quickFieldVal.trim()}
                                style={{ padding: '8px 12px', borderRadius: 8, fontSize: 11, fontWeight: 700, background: 'var(--brand)', color: 'var(--brand-ink)', border: 'none', cursor: 'pointer', opacity: isSavingField || !quickFieldVal.trim() ? 0.5 : 1 }}>
                                {isSavingField ? 'Salvando...' : 'Salvar'}
                              </button>
                            </div>
                            {linkPgto && <a href={linkPgto} target="_blank" rel="noopener noreferrer" style={{ fontSize: 11, color: 'var(--brand)', textDecoration: 'none', wordBreak: 'break-all' }}>🔗 {linkPgto}</a>}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Documents */}
                  {(() => {
                    const contratoRaw = f.find(x => x.phase_field?.id === 'contrato' || x.phase_field?.id === 'contrato_assinado');
                    const contratoValue = (() => {
                      const raw = contratoRaw?.array_value ?? contratoRaw?.report_value ?? contratoRaw?.value;
                      if (Array.isArray(raw)) return raw[0] ? String(raw[0]) : '';
                      return String(raw || '').trim();
                    })();
                    if (!boletoPdf && !nfPdf && !contratoValue) return null;
                    return (
                      <>
                        <SectionLabel>Documentos</SectionLabel>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {contratoValue && (
                            <a href={contratoValue} target="_blank" rel="noopener noreferrer"
                              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 12, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', border: '1px solid var(--brand-line)', color: 'var(--brand-ink)', background: 'var(--brand-soft)', textDecoration: 'none' }}>
                              <Paperclip style={{ width: 12, height: 12 }} /> Contrato
                            </a>
                          )}
                          {boletoPdf && (
                            <a href={boletoPdf} target="_blank" rel="noopener noreferrer"
                              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 12, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', border: '1px solid rgba(59,130,246,0.3)', color: '#93c5fd', background: 'rgba(59,130,246,0.08)', textDecoration: 'none' }}>
                              <ExternalLink style={{ width: 12, height: 12 }} /> Boleto PDF
                            </a>
                          )}
                          {nfPdf && (
                            <a href={nfPdf} target="_blank" rel="noopener noreferrer"
                              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 12, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', border: '1px solid rgba(46,184,114,0.3)', color: '#6ee7b7', background: 'rgba(46,184,114,0.08)', textDecoration: 'none' }}>
                              <ExternalLink style={{ width: 12, height: 12 }} /> Nota Fiscal
                            </a>
                          )}
                        </div>
                      </>
                    );
                  })()}

                  {/* Extra fields */}
                  {(() => {
                    const SHOWN_IDS = new Set([
                      'nome_completo', 'cpf', 'rg', 'data_de_nascimento', 'estado_civil',
                      'email', 'telefone_1', 'cidade_atual', 'endere_o',
                      'conex_o_de_database', 'valor_total_da_negocia_o',
                      'qual_a_porcentagem_de_desconto_da_negocia_o',
                      'condi_o_de_pagamento_1', 'forma_de_pagamento',
                      'condi_o_de_pagamento_2', 'data_de_vencimento', 'ra',
                      'link_do_pagamento', 'boleto', 'nota_fiscal', 'contrato', 'contrato_assinado',
                    ]);

                    type Extra = { label: string; value: string; isUrl: boolean; key: string };
                    const extras: Extra[] = [];
                    for (const x of f) {
                      const id = x.phase_field?.id || '';
                      if (!id || SHOWN_IDS.has(id)) continue;
                      const raw = x.array_value ?? x.report_value ?? x.value;
                      const str = Array.isArray(raw) ? (raw as unknown[]).filter(Boolean).join(', ') : String(raw || '').trim();
                      if (!str) continue;
                      extras.push({
                        label: x.phase_field?.label || x.name || id,
                        value: str,
                        isUrl: /^https?:\/\//i.test(str),
                        key: `${id}-${extras.length}`,
                      });
                    }
                    if (!extras.length) return null;

                    const categorize = (e: Extra): string => {
                      const t = `${e.label} ${e.key}`.toLowerCase()
                        .normalize('NFD').replace(/[̀-ͯ]/g, '');
                      if (e.isUrl || /\b(pdf|anexo|arquivo|documento|comprovante|certidao|diploma|historico|rg |cnh|foto)\b/.test(t)) return 'Documentos';
                      if (/\b(empresa|cnpj|razao social|cargo|profissao|trabalho|ocupacao|area de atuacao|tempo de empresa|renda|salario)\b/.test(t)) return 'Dados empresa / profissional';
                      if (/\b(graduacao|pos|mestrado|doutorado|formacao|instituicao|faculdade|universidade|ano de conclusao|escolaridade|curso anterior|nivel)\b/.test(t)) return 'Dados acadêmicos';
                      if (/\b(endereco|cep|bairro|logradouro|numero|complemento|cidade|estado|uf|pais|nacionalidade|naturalidade)\b/.test(t)) return 'Endereço & localização';
                      if (/\b(nome|cpf|rg|nascimento|idade|sexo|genero|civil|mae|pai|dependente|email|telefone|celular|whatsapp|contato)\b/.test(t)) return 'Dados do candidato';
                      if (/\b(valor|desconto|parcela|pagamento|vencimento|entrada|boleto|link|ra|matricula|condicao|forma|preco|taxa|financeiro)\b/.test(t)) return 'Negociação & pagamento';
                      if (/\b(curso|turma|modalidade|polo|inicio|turno|disciplina|periodo|semestre)\b/.test(t)) return 'Curso & matrícula';
                      return 'Outros';
                    };

                    const CATEGORY_ORDER = [
                      'Dados do candidato', 'Endereço & localização', 'Dados empresa / profissional',
                      'Dados acadêmicos', 'Curso & matrícula', 'Negociação & pagamento', 'Documentos', 'Outros',
                    ];

                    const grouped: Record<string, Extra[]> = {};
                    for (const e of extras) {
                      const cat = categorize(e);
                      if (!grouped[cat]) grouped[cat] = [];
                      grouped[cat].push(e);
                    }

                    return (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 4 }}>
                          <p style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.2em', color: 'var(--brand)' }}>
                            Campos adicionais ({extras.length})
                          </p>
                          <button onClick={() => setFullFieldsOpen(o => !o)}
                            style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: 4, color: 'var(--ink-3)', background: 'none', border: 'none', cursor: 'pointer' }}>
                            <FileText style={{ width: 12, height: 12 }} />
                            {fullFieldsOpen ? 'Ocultar' : 'Expandir'}
                            <ChevronRight style={{ width: 12, height: 12, transform: fullFieldsOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }} />
                          </button>
                        </div>
                        {fullFieldsOpen && CATEGORY_ORDER.filter(c => grouped[c]?.length).map(cat => (
                          <div key={cat}>
                            <SectionLabel>{cat} ({grouped[cat].length})</SectionLabel>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                              {grouped[cat].map(e => <DataRow key={e.key} label={e.label} value={e.value} link={e.isUrl} />)}
                            </div>
                          </div>
                        ))}
                      </>
                    );
                  })()}

                  {/* Quick actions */}
                  <SectionLabel>Ações rápidas</SectionLabel>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                    <div style={{ borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 10, ...S.card }}>
                      <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-0)' }}>Atualizar campo</p>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <select value={quickFieldId} onChange={e => setQuickFieldId(e.target.value)}
                          style={{ width: '100%', borderRadius: 12, padding: '8px 10px', fontSize: 12, outline: 'none', ...S.select }}>
                          {editableFields.map(ef => <option key={ef.id} value={ef.id}>{ef.label}</option>)}
                        </select>
                        <input type="text" value={quickFieldVal} onChange={e => setQuickFieldVal(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && void updateQuickField()}
                          style={{ width: '100%', borderRadius: 12, padding: '8px 10px', fontSize: 12, outline: 'none', ...S.input }}
                          placeholder="Novo valor…" />
                      </div>
                      <button onClick={() => void updateQuickField()}
                        disabled={isSavingField || !quickFieldVal.trim()}
                        style={{ width: '100%', padding: '8px 0', borderRadius: 12, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: isSavingField || !quickFieldVal.trim() ? 'not-allowed' : 'pointer', opacity: isSavingField || !quickFieldVal.trim() ? 0.4 : 1, background: 'var(--brand)', color: 'var(--brand-ink)', border: 'none' }}>
                        {isSavingField && <Loader2 style={{ width: 12, height: 12, animation: 'spin 0.8s linear infinite' }} />}
                        {isSavingField ? 'Salvando…' : 'Salvar'}
                      </button>
                    </div>

                    <div style={{ borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 10, ...S.card }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-0)' }}>Mover fase</p>
                        <PhaseBadge phaseId={card.current_phase?.id} label={card.current_phase?.name} small />
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                        {CLOSER_PHASES.map(p => (
                          <button key={p.id} onClick={() => setDestPhaseId(p.id)}
                            style={{ padding: '2px 6px', borderRadius: 4, fontSize: 9, fontWeight: 700, textTransform: 'uppercase', cursor: 'pointer', border: 'none', transition: 'all 0.15s', ...(destPhaseId === p.id ? { background: 'var(--brand-soft)', color: 'var(--brand-ink)', outline: '1px solid var(--brand-line)' } : { background: 'var(--bg-3)', color: 'var(--ink-3)', outline: '1px solid var(--line)' }) }}>
                            {p.label}
                          </button>
                        ))}
                      </div>
                      <button onClick={() => void movePhase()}
                        disabled={isMoving || !destPhaseId.trim()}
                        style={{ width: '100%', padding: '8px 0', borderRadius: 12, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: isMoving || !destPhaseId.trim() ? 'not-allowed' : 'pointer', opacity: isMoving || !destPhaseId.trim() ? 0.4 : 1, background: 'var(--brand)', color: 'var(--brand-ink)', border: 'none' }}>
                        {isMoving && <Loader2 style={{ width: 12, height: 12, animation: 'spin 0.8s linear infinite' }} />}
                        {isMoving ? 'Movendo…' : 'Confirmar'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        {/* RIGHT: History + Notes */}
        <div style={{ display: 'flex', flexDirection: 'column', borderLeft: '1px solid var(--line)', flexShrink: 0, width: 280, overflow: 'hidden' }}>
          <div style={{ flexShrink: 0, padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
            <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>HISTÓRICO</p>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
            {!card ? (
              <p style={{ fontSize: 12, textAlign: 'center', padding: '24px 0', color: 'var(--ink-3)' }}>Nenhum card selecionado.</p>
            ) : (card.phases_history || []).length === 0 ? (
              <p style={{ fontSize: 12, textAlign: 'center', padding: '24px 0', color: 'var(--ink-3)' }}>Sem histórico disponível.</p>
            ) : (
              <div>
                {card.phases_history!.map((ph, i) => (
                  <div key={i} style={{ display: 'flex', gap: 12 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0, paddingTop: 4 }}>
                      <div style={{ width: 8, height: 8, borderRadius: '50%', background: i === 0 ? 'var(--brand)' : 'var(--line-2)', boxShadow: i === 0 ? '0 0 6px var(--brand-soft)' : 'none' }} />
                      {i < card.phases_history!.length - 1 && (
                        <div style={{ width: 1, flex: 1, marginTop: 4, marginBottom: 4, background: 'var(--line)', minHeight: 20 }} />
                      )}
                    </div>
                    <div style={{ flex: 1, paddingBottom: 12 }}>
                      <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-0)' }}>{ph.phase?.name || '—'}</p>
                      <p style={{ fontSize: 10, marginTop: 2, color: 'var(--ink-3)' }}>{formatDate(ph.firstTimeIn)}</p>
                      {ph.duration != null && ph.duration > 0 && (
                        <p style={{ fontSize: 10, fontWeight: 600, marginTop: 2, color: 'var(--brand)' }}>{formatDuration(ph.duration)}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ flexShrink: 0, padding: 12, borderTop: '1px solid var(--line)', background: 'var(--bg-1)' }}>
            <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 4, color: 'var(--ink-3)' }}>ADICIONAR COMENTÁRIO NO PIPEFY</p>
            <p style={{ fontSize: 10, lineHeight: 1.4, marginBottom: 8, color: 'var(--ink-3)' }}>Publica no card Pipefy e mantém registro interno de auditoria.</p>
            <textarea
              value={noteText}
              onChange={e => setNoteText(e.target.value)}
              placeholder="Escreva um comentário..."
              rows={3}
              style={{ width: '100%', borderRadius: 12, padding: 10, fontSize: 12, resize: 'none', outline: 'none', background: 'var(--bg-2)', border: '1px solid var(--line)', color: 'var(--ink-0)', fontFamily: 'inherit' }}
            />
            {noteMsg && (
              <p style={{ fontSize: 10, marginTop: 4, color: noteMsg.includes('Erro') ? 'var(--neg)' : 'var(--pos)' }}>{noteMsg}</p>
            )}
            <button
              onClick={() => void saveNote()}
              disabled={isSavingNote || !noteText.trim() || !card}
              style={{ marginTop: 8, width: '100%', padding: '8px 0', borderRadius: 12, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: isSavingNote || !noteText.trim() || !card ? 'not-allowed' : 'pointer', opacity: isSavingNote || !noteText.trim() || !card ? 0.4 : 1, background: 'var(--brand)', color: 'var(--brand-ink)', border: 'none' }}>
              {isSavingNote && <Loader2 style={{ width: 12, height: 12, animation: 'spin 0.8s linear infinite' }} />}
              Publicar comentário
            </button>
          </div>
        </div>
      </div>

      {/* BOTTOM: Pagination */}
      <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', height: 44, borderTop: '1px solid var(--line)', background: 'var(--bg-1)' }}>
        <button
          onClick={() => setSelectedIdx(Math.max(0, selectedIdx - 1))}
          disabled={selectedIdx <= 0}
          style={{ padding: 6, borderRadius: 8, border: '1px solid var(--line)', color: 'var(--ink-2)', cursor: selectedIdx <= 0 ? 'not-allowed' : 'pointer', opacity: selectedIdx <= 0 ? 0.3 : 1, background: 'transparent' }}>
          <ChevronLeft style={{ width: 14, height: 14 }} />
        </button>

        <span style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums', color: 'var(--ink-2)' }}>
          {filteredQueue.length > 0 ? `${selectedIdx + 1} / ${filteredQueue.length}` : '0 / 0'}
        </span>

        <button
          onClick={() => setSelectedIdx(Math.min(filteredQueue.length - 1, selectedIdx + 1))}
          disabled={selectedIdx >= filteredQueue.length - 1}
          style={{ padding: 6, borderRadius: 8, border: '1px solid var(--line)', color: 'var(--ink-2)', cursor: selectedIdx >= filteredQueue.length - 1 ? 'not-allowed' : 'pointer', opacity: selectedIdx >= filteredQueue.length - 1 ? 0.3 : 1, background: 'transparent' }}>
          <ChevronRight style={{ width: 14, height: 14 }} />
        </button>

        <div style={{ flex: 1 }} />

        {isLoadingQueue ? (
          <span style={{ fontSize: 10, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--ink-3)' }}>
            <Loader2 style={{ width: 12, height: 12, animation: 'spin 0.8s linear infinite' }} /> Carregando...
          </span>
        ) : (
          <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>
            {queueCards.length} contratos
          </span>
        )}

        <button
          onClick={() => { setSelectedIdx(0); void loadQueue(); }}
          style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 8px', borderRadius: 8, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.14em', border: '1px solid var(--line)', color: 'var(--ink-3)', cursor: 'pointer', background: 'transparent' }}
          title="Recarregar">
          <RotateCcw style={{ width: 12, height: 12 }} /> R
        </button>
      </div>
    </div>
  );
}
