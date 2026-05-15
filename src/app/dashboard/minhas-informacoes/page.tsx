'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Link2,
  Loader2,
  PhoneCall,
  RefreshCw,
  Target,
  Timer,
  TrendingUp,
  UserRound,
} from 'lucide-react';
import { DashboardEmptyState, DashboardErrorState } from '@/components/dashboard-bi/DashboardState';
import { DashboardFilterBar } from '@/components/dashboard';
import { allOptionIds, buildFilterOptions, currentSemesterStart, displayValue, toIsoDate } from '@/lib/dashboard/filters';

interface PersonalLead {
  cardId: string;
  project: string;
  name: string;
  stage: string;
  owner: string;
  course: string;
  origin: string;
  campaign: string;
  adset: string;
  city: string;
  createdAt: string | null;
  updatedAt: string | null;
  daysSinceUpdate: number | null;
  meetingAt: string | null;
  isScheduled: boolean;
  isRealized: boolean;
  isWon: boolean;
  isLost: boolean;
  value: number;
}

interface CalendarEvent {
  id: string;
  summary: string;
  location: string;
  htmlLink: string;
  start: string;
  end: string;
  isAllDay: boolean;
}

interface GoToCall {
  id: string;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number;
  direction: string;
  result: string;
  participants: string;
}

interface PersonalStats {
  total: number;
  active: number;
  scheduled: number;
  realized: number;
  won: number;
  lost: number;
  stale: number;
  revenue: number;
  scheduleRate: number;
  winRate: number;
}

interface PersonalInfoData {
  profile: {
    name: string;
    email: string;
    aliases: string[];
    matchEmail: string;
    usesAliasFallback: boolean;
  };
  google: {
    status: 'connected' | 'disconnected' | 'needs_reconnect';
    email: string | null;
  };
  goto: {
    status: 'connected' | 'disconnected' | 'needs_reconnect';
    accountName: string | null;
    principal: string | null;
    updatedAt: string | null;
    error: string | null;
    total: number;
    inbound: number;
    outbound: number;
    answered: number;
    totalDuration: number;
    avgDuration: number;
    recent: GoToCall[];
  };
  stats: PersonalStats;
  byProject: {
    extensao: PersonalStats;
    vestibular: PersonalStats;
  };
  stages: Array<{ stage: string; count: number }>;
  calendarEvents: CalendarEvent[];
  upcomingLeadMeetings: PersonalLead[];
  staleLeads: PersonalLead[];
  leads: PersonalLead[];
}

const formatDateTime = (value: string | null) => {
  if (!value) return 'Sem data';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sem data';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatPercent = (value: number) =>
  `${(value * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

const formatCurrency = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

const formatDuration = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0s';
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  if (minutes < 1) return `${remainingSeconds}s`;
  if (minutes < 60) return `${minutes}m ${remainingSeconds}s`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
};

const pipefyCardUrl = (cardId: string) =>
  cardId ? `https://app.pipefy.com/open-cards/${encodeURIComponent(cardId)}` : '';

const startOfDay = (date: Date) => {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
};

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const formatShortDay = (date: Date) =>
  date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

const formatWeekday = (date: Date) =>
  date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');

const googleCalendarDayUrl = (date: Date) =>
  `https://calendar.google.com/calendar/u/0/r/day/${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;

const formatEventHour = (event: CalendarEvent) => {
  if (event.isAllDay) return 'Dia todo';
  const date = new Date(event.start);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
};

const parseDateValue = (value: string | null | undefined) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const isWithinDateRange = (value: string | null | undefined, range: { fromDate: string; toDate: string } | null) => {
  if (!range || (!range.fromDate && !range.toDate)) return true;
  const date = parseDateValue(value);
  if (!date) return false;
  const time = startOfDay(date).getTime();
  if (range.fromDate) {
    const from = startOfDay(new Date(`${range.fromDate}T00:00:00`)).getTime();
    if (time < from) return false;
  }
  if (range.toDate) {
    const to = startOfDay(new Date(`${range.toDate}T00:00:00`)).getTime();
    if (time > to) return false;
  }
  return true;
};

const matchesSelectedFilter = (value: unknown, selected: Set<string>) =>
  selected.size === 0 || selected.has(displayValue(value));

const buildStatsClient = (leads: PersonalLead[]): PersonalStats => {
  const total = leads.length;
  const active = leads.filter((lead) => !lead.isWon && !lead.isLost).length;
  const scheduled = leads.filter((lead) => lead.isScheduled).length;
  const realized = leads.filter((lead) => lead.isRealized).length;
  const won = leads.filter((lead) => lead.isWon).length;
  const lost = leads.filter((lead) => lead.isLost).length;
  const stale = leads.filter((lead) => !lead.isWon && !lead.isLost && (lead.daysSinceUpdate ?? 0) >= 7).length;
  const revenue = leads.reduce((acc, lead) => acc + (lead.isWon ? lead.value || 0 : 0), 0);

  return {
    total,
    active,
    scheduled,
    realized,
    won,
    lost,
    stale,
    revenue,
    scheduleRate: total > 0 ? scheduled / total : 0,
    winRate: total > 0 ? won / total : 0,
  };
};

function KpiTile({
  title,
  value,
  subtitle,
  icon,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="panel p-5">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <p style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-3)', fontWeight: 700 }}>{title}</p>
        <span style={{ color: 'var(--brand)' }}>{icon}</span>
      </div>
      <p style={{ marginTop: 10, fontSize: 28, fontWeight: 800, color: 'var(--ink-0)', lineHeight: 1 }}>{value}</p>
      <p style={{ marginTop: 8, fontSize: 12, color: 'var(--ink-2)' }}>{subtitle}</p>
    </div>
  );
}

function StatusPill({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'ok' | 'warn' }) {
  const color = tone === 'ok' ? 'var(--pos)' : tone === 'warn' ? 'var(--warn)' : 'var(--ink-2)';
  const bg = tone === 'ok' ? 'rgba(34,197,94,0.1)' : tone === 'warn' ? 'rgba(234,179,8,0.1)' : 'var(--bg-2)';
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', padding: '4px 8px', borderRadius: 999, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color, background: bg, border: '1px solid var(--line)' }}>
      {children}
    </span>
  );
}

export default function MinhasInformacoesPage() {
  const [data, setData] = useState<PersonalInfoData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [gotoNotice, setGotoNotice] = useState<{ tone: 'ok' | 'warn'; message: string } | null>(null);
  const [fromDate, setFromDate] = useState<string>(toIsoDate(currentSemesterStart()));
  const [toDate, setToDate] = useState<string>('');
  const [selectedSetores, setSelectedSetores] = useState<Set<string>>(new Set());
  const [selectedCursos, setSelectedCursos] = useState<Set<string>>(new Set());
  const [selectedOrigens, setSelectedOrigens] = useState<Set<string>>(new Set());
  const [selectedCampanhas, setSelectedCampanhas] = useState<Set<string>>(new Set());
  const [selectedConjuntos, setSelectedConjuntos] = useState<Set<string>>(new Set());
  const [openFilter, setOpenFilter] = useState<string | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/minhas-informacoes', { cache: 'no-store' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Falha ao carregar dados.');
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar dados.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const gotoResult = new URLSearchParams(window.location.search).get('goto');
    if (gotoResult === 'connected') {
      setGotoNotice({ tone: 'ok', message: 'GoTo conectado. Dados atualizados com a sua conta.' });
    } else if (gotoResult === 'denied') {
      setGotoNotice({ tone: 'warn', message: 'Conexao GoTo cancelada pelo usuario.' });
    } else if (gotoResult === 'misconfigured') {
      setGotoNotice({ tone: 'warn', message: 'GoTo OAuth nao esta configurado no servidor.' });
    } else if (gotoResult === 'error') {
      setGotoNotice({ tone: 'warn', message: 'Nao foi possivel concluir a conexao com o GoTo.' });
    }
    void loadData();
  }, []);

  const allLeads = useMemo(() => data?.leads || [], [data?.leads]);
  const setorOptions = useMemo(() => buildFilterOptions(allLeads, (lead) => lead.project), [allLeads]);
  const cursoOptions = useMemo(() => buildFilterOptions(allLeads, (lead) => lead.course), [allLeads]);
  const origemOptions = useMemo(() => buildFilterOptions(allLeads, (lead) => lead.origin), [allLeads]);
  const campanhaOptions = useMemo(() => buildFilterOptions(allLeads, (lead) => lead.campaign), [allLeads]);
  const conjuntoOptions = useMemo(() => buildFilterOptions(allLeads, (lead) => lead.adset), [allLeads]);

  useEffect(() => { if (selectedSetores.size === 0 && setorOptions.length > 0) setSelectedSetores(allOptionIds(setorOptions)); }, [selectedSetores.size, setorOptions]);
  useEffect(() => { if (selectedCursos.size === 0 && cursoOptions.length > 0) setSelectedCursos(allOptionIds(cursoOptions)); }, [selectedCursos.size, cursoOptions]);
  useEffect(() => { if (selectedOrigens.size === 0 && origemOptions.length > 0) setSelectedOrigens(allOptionIds(origemOptions)); }, [selectedOrigens.size, origemOptions]);
  useEffect(() => { if (selectedCampanhas.size === 0 && campanhaOptions.length > 0) setSelectedCampanhas(allOptionIds(campanhaOptions)); }, [selectedCampanhas.size, campanhaOptions]);
  useEffect(() => { if (selectedConjuntos.size === 0 && conjuntoOptions.length > 0) setSelectedConjuntos(allOptionIds(conjuntoOptions)); }, [selectedConjuntos.size, conjuntoOptions]);

  const filteredLeads = useMemo(() => {
    return allLeads.filter((lead) => {
      const dateValue = lead.createdAt || lead.updatedAt || lead.meetingAt;
      if (!isWithinDateRange(dateValue, { fromDate, toDate })) return false;
      if (!matchesSelectedFilter(lead.project, selectedSetores)) return false;
      if (!matchesSelectedFilter(lead.course, selectedCursos)) return false;
      if (!matchesSelectedFilter(lead.origin, selectedOrigens)) return false;
      if (!matchesSelectedFilter(lead.campaign, selectedCampanhas)) return false;
      if (!matchesSelectedFilter(lead.adset, selectedConjuntos)) return false;
      return true;
    });
  }, [allLeads, fromDate, selectedCampanhas, selectedConjuntos, selectedCursos, selectedOrigens, selectedSetores, toDate]);
  const filteredStats = useMemo(() => buildStatsClient(filteredLeads), [filteredLeads]);
  const filteredStages = useMemo(() => {
    const stageMap = new Map<string, number>();
    filteredLeads.forEach((lead) => {
      stageMap.set(lead.stage, (stageMap.get(lead.stage) || 0) + 1);
    });
    return Array.from(stageMap.entries()).map(([stage, count]) => ({ stage, count })).sort((a, b) => b.count - a.count);
  }, [filteredLeads]);
  const topStages = useMemo(() => filteredStages.slice(0, 6), [filteredStages]);
  const filteredUpcomingLeadMeetings = useMemo(() => filteredLeads
    .filter((lead) => lead.meetingAt && !lead.isWon && !lead.isLost)
    .sort((a, b) => String(a.meetingAt || '').localeCompare(String(b.meetingAt || '')))
    .slice(0, 12), [filteredLeads]);
  const filteredStaleLeads = useMemo(() => filteredLeads
    .filter((lead) => !lead.isWon && !lead.isLost && (lead.daysSinceUpdate ?? 0) >= 7)
    .sort((a, b) => (b.daysSinceUpdate || 0) - (a.daysSinceUpdate || 0))
    .slice(0, 12), [filteredLeads]);
  const displayedLeads = useMemo(() => filteredLeads
    .slice()
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    .slice(0, 10), [filteredLeads]);
  const filteredCalendarEvents = useMemo(() => (data?.calendarEvents || [])
    .filter((event) => isWithinDateRange(event.start, { fromDate, toDate })), [data?.calendarEvents, fromDate, toDate]);
  const agendaDays = useMemo(() => {
    const today = startOfDay(new Date());
    const days = Array.from({ length: 14 }, (_, index) => {
      const date = new Date(today.getTime() + index * 86400_000);
      return { date, key: dayKey(date), events: [] as CalendarEvent[] };
    });
    const byKey = new Map(days.map((day) => [day.key, day]));

    filteredCalendarEvents.forEach((event) => {
      const date = new Date(event.start);
      if (Number.isNaN(date.getTime())) return;
      const target = byKey.get(dayKey(date));
      if (target) target.events.push(event);
    });

    return days.map((day) => ({
      ...day,
      events: day.events.sort((a, b) => String(a.start).localeCompare(String(b.start))),
    }));
  }, [filteredCalendarEvents]);
  const agendaMax = Math.max(1, ...agendaDays.map((day) => day.events.length));

  if (isLoading && !data) {
    return (
      <div style={{ flex: 1, display: 'grid', placeItems: 'center', background: 'var(--bg-0)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--ink-2)' }}>
          <Loader2 style={{ width: 18, height: 18, animation: 'spin 0.8s linear infinite', color: 'var(--brand)' }} />
          <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.12em' }}>Carregando informações</span>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div style={{ flex: 1, padding: 24, overflow: 'auto' }}>
        <DashboardErrorState title="Não foi possível carregar Minhas Informações" description={error} />
      </div>
    );
  }

  if (!data) return null;

  const googleConnected = data.google.status === 'connected';
  const gotoConnected = data.goto.status === 'connected';
  return (
    <div style={{ flex: 1, overflow: 'auto', background: 'var(--bg-0)' }}>
      <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <header style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <p style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: 4, color: 'var(--ink-3)' }}>DASHBOARD / PESSOAL</p>
            <h1 className="heading-serif" style={{ fontSize: 28, color: 'var(--ink-0)' }}>Minhas Informações</h1>
            <p style={{ fontSize: 13, marginTop: 6, color: 'var(--ink-2)' }}>
              {data.profile.name} · {data.profile.email}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <StatusPill tone={googleConnected ? 'ok' : 'warn'}>
              {googleConnected ? 'Google conectado' : 'Google desconectado'}
            </StatusPill>
            <StatusPill tone={gotoConnected ? 'ok' : 'warn'}>
              {gotoConnected ? 'GoTo conectado' : 'GoTo desconectado'}
            </StatusPill>
            <button
              onClick={() => { window.location.href = '/api/google/auth?next=/dashboard/minhas-informacoes'; }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 14px', borderRadius: 12, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: 'pointer', background: 'var(--brand)', color: 'var(--brand-ink)', border: '1px solid var(--brand)' }}
            >
              <Link2 style={{ width: 14, height: 14 }} />
              {googleConnected ? 'Reconectar' : 'Conectar Agenda'}
            </button>
            <button
              onClick={() => { window.location.href = '/api/goto/auth?next=/dashboard/minhas-informacoes'; }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 14px', borderRadius: 12, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: 'pointer', background: 'var(--bg-2)', color: 'var(--ink-1)', border: '1px solid var(--line)' }}
            >
              <PhoneCall style={{ width: 14, height: 14 }} />
              {gotoConnected ? 'Reconectar GoTo' : 'Conectar GoTo'}
            </button>
            <button
              onClick={() => void loadData()}
              disabled={isLoading}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 14px', borderRadius: 12, fontSize: 12, fontWeight: 700, cursor: isLoading ? 'not-allowed' : 'pointer', opacity: isLoading ? 0.5 : 1, background: 'var(--bg-2)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}
            >
              <RefreshCw style={{ width: 14, height: 14 }} />
              Atualizar
            </button>
          </div>
        </header>

        {gotoNotice && (
          <div
            className="panel p-4"
            style={{
              border: `1px solid ${gotoNotice.tone === 'ok' ? 'var(--pos)' : 'var(--warn)'}`,
              background: gotoNotice.tone === 'ok' ? 'rgba(34,197,94,0.08)' : 'rgba(234,179,8,0.08)',
            }}
          >
            <p style={{ fontSize: 12, color: gotoNotice.tone === 'ok' ? 'var(--pos)' : 'var(--warn)', fontWeight: 700 }}>
              {gotoNotice.message}
            </p>
          </div>
        )}

        <div className="panel p-4">
          <p style={{ fontSize: 12, color: 'var(--ink-2)' }}>
            Cruzamento Pipefy por email: <strong style={{ color: 'var(--ink-0)' }}>{data.profile.matchEmail}</strong>
            {data.profile.usesAliasFallback ? ' · fallback por alias ativo' : ''}
          </p>
        </div>

        <DashboardFilterBar
          fromDate={fromDate}
          toDate={toDate}
          onDateChange={(from, to) => {
            setFromDate(from);
            setToDate(to);
          }}
          onSemester={() => {
            setFromDate(toIsoDate(currentSemesterStart()));
            setToDate('');
          }}
          onAllDates={() => {
            setFromDate('');
            setToDate('');
          }}
          align="left"
          groups={[
            { key: 'setor', label: 'Setor', options: setorOptions, selectedIds: selectedSetores, onChange: setSelectedSetores, onSelectAll: () => setSelectedSetores(allOptionIds(setorOptions)), isOpen: openFilter === 'setor', onToggle: () => setOpenFilter(openFilter === 'setor' ? null : 'setor') },
            { key: 'curso', label: 'Cursos', options: cursoOptions, selectedIds: selectedCursos, onChange: setSelectedCursos, onSelectAll: () => setSelectedCursos(allOptionIds(cursoOptions)), isOpen: openFilter === 'curso', onToggle: () => setOpenFilter(openFilter === 'curso' ? null : 'curso') },
            { key: 'origem', label: 'Origem', options: origemOptions, selectedIds: selectedOrigens, onChange: setSelectedOrigens, onSelectAll: () => setSelectedOrigens(allOptionIds(origemOptions)), isOpen: openFilter === 'origem', onToggle: () => setOpenFilter(openFilter === 'origem' ? null : 'origem') },
            { key: 'campanha', label: 'Campanha', options: campanhaOptions, selectedIds: selectedCampanhas, onChange: setSelectedCampanhas, onSelectAll: () => setSelectedCampanhas(allOptionIds(campanhaOptions)), isOpen: openFilter === 'campanha', onToggle: () => setOpenFilter(openFilter === 'campanha' ? null : 'campanha') },
            { key: 'conjunto', label: 'Conjunto', options: conjuntoOptions, selectedIds: selectedConjuntos, onChange: setSelectedConjuntos, onSelectAll: () => setSelectedConjuntos(allOptionIds(conjuntoOptions)), isOpen: openFilter === 'conjunto', onToggle: () => setOpenFilter(openFilter === 'conjunto' ? null : 'conjunto') },
          ]}
        />

        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
          <KpiTile title="Leads meus" value={filteredStats.total.toLocaleString('pt-BR')} subtitle={`${filteredStats.active} ativos`} icon={<UserRound size={18} />} />
          <KpiTile title="Agendados" value={filteredStats.scheduled.toLocaleString('pt-BR')} subtitle={formatPercent(filteredStats.scheduleRate)} icon={<CalendarDays size={18} />} />
          <KpiTile title="Realizados" value={filteredStats.realized.toLocaleString('pt-BR')} subtitle="Contatos/reuniões efetivas" icon={<CheckCircle2 size={18} />} />
          <KpiTile title="Ganhos" value={filteredStats.won.toLocaleString('pt-BR')} subtitle={formatPercent(filteredStats.winRate)} icon={<Target size={18} />} />
          <KpiTile title="Receita" value={formatCurrency(filteredStats.revenue)} subtitle={`${filteredStats.stale} leads parados`} icon={<TrendingUp size={18} />} />
        </section>

        <section className="grid grid-cols-1 xl:grid-cols-[1.1fr_0.9fr] gap-4">
          <div className="panel p-5">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
              <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--ink-0)' }}>Agenda · próximas 2 semanas</h2>
              <StatusPill tone={googleConnected ? 'ok' : 'warn'}>{filteredCalendarEvents.length} eventos</StatusPill>
            </div>
            {!googleConnected ? (
              <DashboardEmptyState title="Google Agenda não conectado" description="Conecte sua conta para visualizar compromissos aqui." compact />
            ) : filteredCalendarEvents.length === 0 ? (
              <DashboardEmptyState title="Nenhum evento encontrado" description="Sua agenda não tem eventos no período." compact />
            ) : (
              <div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                  {agendaDays.map((day) => {
                    const count = day.events.length;
                    const intensity = count / agendaMax;
                    const bg =
                      count === 0
                        ? 'var(--bg-2)'
                        : intensity > 0.66
                          ? 'var(--brand)'
                          : intensity > 0.33
                            ? 'color-mix(in oklab, var(--brand) 60%, var(--bg-2))'
                            : 'color-mix(in oklab, var(--brand) 30%, var(--bg-2))';
                    const foreground = count > 0 && intensity > 0.66 ? 'var(--brand-ink)' : 'var(--ink-0)';
                    const details = count === 0
                      ? 'Sem compromissos'
                      : day.events.slice(0, 2).map((event) => {
                          const hour = formatEventHour(event);
                          return `${hour ? `${hour} ` : ''}${event.summary || 'Sem título'}`;
                        }).join(' · ');
                    const extra = Math.max(0, count - 2);

                    return (
                      <a
                        key={day.key}
                        href={googleCalendarDayUrl(day.date)}
                        target="_blank"
                        rel="noreferrer"
                        title={`Abrir Google Agenda em ${formatShortDay(day.date)}`}
                        style={{
                          minHeight: 126,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: 10,
                          borderRadius: 8,
                          textDecoration: 'none',
                          background: bg,
                          border: '1px solid var(--line)',
                          color: foreground,
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span style={{ fontSize: 10, color: count > 0 && intensity > 0.66 ? 'var(--brand-ink)' : 'var(--ink-3)', textTransform: 'uppercase' }}>
                            {formatWeekday(day.date)}
                          </span>
                          <span style={{ fontSize: 10, color: count > 0 && intensity > 0.66 ? 'var(--brand-ink)' : 'var(--ink-3)' }}>
                            {formatShortDay(day.date)}
                          </span>
                        </span>
                        <span style={{ fontSize: 24, fontWeight: 800, lineHeight: 1 }}>
                          {count > 0 ? count : '-'}
                        </span>
                        <span style={{ fontSize: 11, lineHeight: 1.35, color: count > 0 && intensity > 0.66 ? 'var(--brand-ink)' : 'var(--ink-2)', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' }}>
                          {details}{extra > 0 ? ` · +${extra}` : ''}
                        </span>
                      </a>
                    );
                  })}
                </div>

                <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', fontSize: 11, color: 'var(--ink-3)' }}>
                  <span>
                    Clique em um dia para abrir o Google Agenda naquela data.
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ textTransform: 'uppercase' }}>menos</span>
                    <span style={{ width: 12, height: 12, borderRadius: 3, background: 'var(--bg-2)', border: '1px solid var(--line)' }} />
                    <span style={{ width: 12, height: 12, borderRadius: 3, background: 'color-mix(in oklab, var(--brand) 30%, var(--bg-2))', border: '1px solid var(--line)' }} />
                    <span style={{ width: 12, height: 12, borderRadius: 3, background: 'color-mix(in oklab, var(--brand) 60%, var(--bg-2))', border: '1px solid var(--line)' }} />
                    <span style={{ width: 12, height: 12, borderRadius: 3, background: 'var(--brand)', border: '1px solid var(--line)' }} />
                    <span style={{ textTransform: 'uppercase' }}>mais</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="panel p-5">
            <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--ink-0)', marginBottom: 14 }}>Funil pessoal</h2>
            {topStages.length === 0 ? (
              <DashboardEmptyState title="Sem etapas para exibir" description="Aguarde a próxima sincronização com os emails de responsáveis do Pipefy." compact />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {topStages.map((stage) => {
                  const pct = filteredStats.total > 0 ? stage.count / filteredStats.total : 0;
                  return (
                    <div key={stage.stage}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, color: 'var(--ink-2)' }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{stage.stage}</span>
                        <strong style={{ color: 'var(--ink-0)' }}>{stage.count}</strong>
                      </div>
                      <div style={{ marginTop: 6, height: 6, borderRadius: 999, background: 'var(--bg-3)', overflow: 'hidden' }}>
                        <div style={{ width: `${Math.max(4, pct * 100)}%`, height: '100%', background: 'var(--brand)' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <LeadList title="Próximas reuniões dos meus leads" leads={filteredUpcomingLeadMeetings} empty="Nenhuma reunião de lead nos próximos 14 dias." icon={<Clock3 size={16} />} />
          <LeadList title="Leads parados" leads={filteredStaleLeads} empty="Nenhum lead parado há 7 dias ou mais." icon={<AlertTriangle size={16} />} />
        </section>

        <section className="panel p-5">
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--ink-0)' }}>GoTo · minhas ligações</h2>
              <p style={{ marginTop: 4, fontSize: 12, color: 'var(--ink-3)' }}>
                Últimos 14 dias{data.goto.accountName ? ` · ${data.goto.accountName}` : ''}
              </p>
            </div>
            <StatusPill tone={gotoConnected ? 'ok' : 'warn'}>
              {gotoConnected ? `${data.goto.total} chamadas` : 'não conectado'}
            </StatusPill>
          </div>

          {!gotoConnected ? (
            <div style={{ display: 'grid', gap: 12 }}>
              <DashboardEmptyState
                title={data.goto.status === 'needs_reconnect' ? 'GoTo precisa reconectar' : 'GoTo ainda não conectado'}
                description={data.goto.error || 'Conecte sua conta GoTo para cruzar as chamadas com seu email e aliases do perfil.'}
                compact
              />
              <button
                type="button"
                onClick={() => { window.location.href = '/api/goto/auth?next=/dashboard/minhas-informacoes'; }}
                style={{ justifySelf: 'start', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 14px', borderRadius: 12, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: 'pointer', background: 'var(--brand)', color: 'var(--brand-ink)', border: '1px solid var(--brand)' }}
              >
                <PhoneCall style={{ width: 14, height: 14 }} />
                Conectar GoTo
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 16 }}>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                <MiniMetric label="Chamadas" value={data.goto.total.toLocaleString('pt-BR')} icon={<PhoneCall size={15} />} />
                <MiniMetric label="Atendidas" value={data.goto.answered.toLocaleString('pt-BR')} icon={<CheckCircle2 size={15} />} />
                <MiniMetric label="Entrada / Saída" value={`${data.goto.inbound} / ${data.goto.outbound}`} icon={<TrendingUp size={15} />} />
                <MiniMetric label="Duração média" value={formatDuration(data.goto.avgDuration)} icon={<Timer size={15} />} />
              </div>

              {data.goto.recent.length === 0 ? (
                <DashboardEmptyState title="Nenhuma ligação sua encontrada" description="O cruzamento usa email, nome e aliases do seu perfil contra os participantes retornados pelo GoTo." compact />
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', minWidth: 780, borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--line)' }}>
                        {['Quando', 'Direção', 'Resultado', 'Duração', 'Participantes'].map((header) => (
                          <th key={header} style={{ padding: '10px 8px', textAlign: 'left', fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>{header}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.goto.recent.map((call) => (
                        <tr key={call.id} style={{ borderBottom: '1px solid var(--line)' }}>
                          <td style={{ padding: '12px 8px', color: 'var(--ink-0)', fontSize: 13, fontWeight: 700 }}>{formatDateTime(call.startedAt)}</td>
                          <td style={{ padding: '12px 8px', color: 'var(--ink-2)', fontSize: 12 }}>{call.direction}</td>
                          <td style={{ padding: '12px 8px', color: 'var(--ink-2)', fontSize: 12 }}>{call.result}</td>
                          <td style={{ padding: '12px 8px', color: 'var(--ink-3)', fontSize: 12 }}>{formatDuration(call.durationSeconds)}</td>
                          <td style={{ padding: '12px 8px', color: 'var(--ink-2)', fontSize: 12, maxWidth: 360, whiteSpace: 'normal' }}>{call.participants}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="panel p-5">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
            <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--ink-0)' }}>Meus leads recentes</h2>
            <StatusPill>{displayedLeads.length} exibidos de {filteredLeads.length}</StatusPill>
          </div>
          {displayedLeads.length === 0 ? (
            <DashboardEmptyState title="Nenhum lead encontrado" description="O cruzamento usa o email da sua conta contra o email do responsável no Pipefy." compact />
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', minWidth: 1080, borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--line)' }}>
                    {['Lead', 'Responsáveis', 'Projeto', 'Etapa', 'Curso', 'Última atualização', 'Status', 'Pipefy'].map((header) => (
                      <th key={header} style={{ padding: '10px 8px', textAlign: 'left', fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.14em', color: 'var(--ink-3)' }}>{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {displayedLeads.map((lead) => (
                    <tr
                      key={`${lead.project}-${lead.cardId}`}
                      onClick={() => {
                        const url = pipefyCardUrl(lead.cardId);
                        if (url) window.open(url, '_blank', 'noopener,noreferrer');
                      }}
                      style={{ borderBottom: '1px solid var(--line)', cursor: lead.cardId ? 'pointer' : 'default' }}
                      title={lead.cardId ? 'Abrir card no Pipefy' : undefined}
                    >
                      <td style={{ padding: '12px 8px', color: 'var(--ink-0)', fontSize: 13, fontWeight: 700 }}>{lead.name}</td>
                      <td style={{ padding: '12px 8px', color: 'var(--ink-2)', fontSize: 12, maxWidth: 260, whiteSpace: 'normal' }}>{lead.owner || 'Sem responsável'}</td>
                      <td style={{ padding: '12px 8px', color: 'var(--ink-2)', fontSize: 12 }}>{lead.project}</td>
                      <td style={{ padding: '12px 8px', color: 'var(--ink-2)', fontSize: 12 }}>{lead.stage}</td>
                      <td style={{ padding: '12px 8px', color: 'var(--ink-2)', fontSize: 12 }}>{lead.course}</td>
                      <td style={{ padding: '12px 8px', color: 'var(--ink-3)', fontSize: 12 }}>{formatDateTime(lead.updatedAt)}</td>
                      <td style={{ padding: '12px 8px' }}>
                        <StatusPill tone={lead.isWon ? 'ok' : lead.isLost || (lead.daysSinceUpdate || 0) >= 7 ? 'warn' : 'neutral'}>
                          {lead.isWon ? 'Ganho' : lead.isLost ? 'Perdido' : (lead.daysSinceUpdate || 0) >= 7 ? 'Parado' : 'Ativo'}
                        </StatusPill>
                      </td>
                      <td style={{ padding: '12px 8px' }}>
                        <button
                          type="button"
                          disabled={!lead.cardId}
                          onClick={(event) => {
                            event.stopPropagation();
                            const url = pipefyCardUrl(lead.cardId);
                            if (url) window.open(url, '_blank', 'noopener,noreferrer');
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '7px 10px',
                            borderRadius: 8,
                            border: '1px solid var(--line)',
                            background: 'var(--bg-2)',
                            color: lead.cardId ? 'var(--ink-1)' : 'var(--ink-3)',
                            cursor: lead.cardId ? 'pointer' : 'not-allowed',
                            fontSize: 11,
                            fontWeight: 700,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <ExternalLink style={{ width: 12, height: 12 }} />
                          Abrir
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function MiniMetric({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div style={{ padding: 12, borderRadius: 8, background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
        <span style={{ fontSize: 10, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.12em', fontWeight: 700 }}>{label}</span>
        <span style={{ color: 'var(--brand)' }}>{icon}</span>
      </div>
      <p style={{ marginTop: 8, fontSize: 20, lineHeight: 1, fontWeight: 800, color: 'var(--ink-0)' }}>{value}</p>
    </div>
  );
}

function LeadList({
  title,
  leads,
  empty,
  icon,
}: {
  title: string;
  leads: PersonalLead[];
  empty: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="panel p-5">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <span style={{ color: 'var(--brand)' }}>{icon}</span>
        <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--ink-0)' }}>{title}</h2>
      </div>
      {leads.length === 0 ? (
        <DashboardEmptyState title={empty} description="" compact />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {leads.slice(0, 8).map((lead) => (
            <div key={`${lead.project}-${lead.cardId}`} style={{ padding: 12, borderRadius: 12, background: 'var(--bg-2)', border: '1px solid var(--line)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-0)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{lead.name}</p>
                <StatusPill tone={lead.isWon ? 'ok' : lead.isLost ? 'warn' : 'neutral'}>{lead.project}</StatusPill>
              </div>
              <p style={{ marginTop: 6, fontSize: 11, color: 'var(--ink-3)' }}>
                {lead.meetingAt ? formatDateTime(lead.meetingAt) : `${lead.daysSinceUpdate ?? 0} dias sem atualização`} · {lead.stage}
              </p>
              {lead.owner && (
                <p style={{ marginTop: 4, fontSize: 11, color: 'var(--ink-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  Responsáveis: {lead.owner}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
