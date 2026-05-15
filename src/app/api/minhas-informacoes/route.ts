import { NextRequest, NextResponse } from 'next/server';
import { getAppSession } from '@/lib/auth/session';
import { writeAuditLog } from '@/lib/audit';
import { getSupabaseServiceClient } from '@/lib/supabase/server';
import {
  fetchPrimaryCalendarEvents,
  getGoogleIntegration,
  getValidGoogleAccessToken,
} from '@/lib/google/calendar';
import {
  getGoToIntegration,
} from '@/lib/goto/connect';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface ProfileRow {
  id: string;
  email: string;
  name: string;
  display_name?: string | null;
  pipefy_responsible_aliases?: string[] | null;
}

interface LeadRow {
  card_id?: string;
  pipe?: string;
  nome_lead?: string;
  etapa_atual?: string;
  data_criacao?: string;
  data_atualizacao?: string;
  responsavel_sdr?: string;
  responsavel_sdr_email?: string;
  responsavel_closer?: string;
  responsavel_closer_email?: string;
  responsavel?: string;
  responsavel_email?: string;
  curso_etiqueta?: string;
  curso_interesse?: string;
  curso_final?: string;
  origem_lead?: string;
  campanha_de_origem?: string;
  campanha?: string;
  utm_campaign?: string;
  conjunto_anuncios?: string;
  conjunto_nome?: string;
  cidade?: string;
  data_reuniao?: string;
  data_reuniao_visita?: string;
  passou_por_agendada?: string;
  passou_por_realizada?: string;
  lead_atendeu?: string;
  venda_confirmada?: string;
  motivo_perda?: string;
  valor_venda?: string;
  valor_negociado?: string;
}

type ProjectName = 'Extensão' | 'Vestibular';

const normalize = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

const splitValues = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(splitValues);

  const raw = String(value || '').trim();
  if (!raw) return [];

  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.flatMap(splitValues);
    } catch {}
  }

  return raw
    .split(/\s*(?:;|\|)\s*/)
    .flatMap((part) => part.split(/\s*,\s*/))
    .map((item) => item.trim())
    .filter(Boolean);
};

const normalizedValues = (value: unknown) => splitValues(value).map(normalize).filter(Boolean);

const includesAnyAlias = (value: unknown, aliases: Set<string>) => {
  const values = normalizedValues(value);
  return values.some((item) => aliases.has(item));
};

const hasAnyValue = (...values: unknown[]) => values.some((value) => normalizedValues(value).length > 0);

const emailMatches = (value: unknown, email: string) => {
  return normalizedValues(value).some((item) => item === email);
};

const leadMatchesVisibleOwner = (
  ownerValues: unknown[],
  emailValues: unknown[],
  profileEmail: string,
  aliases: Set<string>,
) => {
  if (ownerValues.some((value) => includesAnyAlias(value, aliases))) return true;
  if (hasAnyValue(...ownerValues)) return false;
  return emailValues.some((value) => emailMatches(value, profileEmail));
};

const yes = (value: unknown) => ['sim', 'yes', 'true', '1'].includes(normalize(value));

const isLost = (lead: LeadRow) => {
  const stage = normalize(lead.etapa_atual);
  return stage.includes('perd') || Boolean(String(lead.motivo_perda || '').trim());
};

const isWon = (lead: LeadRow) => {
  const stage = normalize(lead.etapa_atual);
  return yes(lead.venda_confirmada) || stage.includes('ganho') || stage.includes('matric');
};

const isScheduled = (lead: LeadRow) => {
  const stage = normalize(lead.etapa_atual);
  return yes(lead.passou_por_agendada) || stage.includes('agend') || Boolean(String(lead.data_reuniao || lead.data_reuniao_visita || '').trim());
};

const isRealized = (lead: LeadRow) => {
  const stage = normalize(lead.etapa_atual);
  return yes(lead.passou_por_realizada) || yes(lead.lead_atendeu) || stage.includes('realiz');
};

const parseMoney = (value: unknown) => {
  let text = String(value || '').trim();
  if (!text) return 0;
  const match = text.match(/[\d.,]+/);
  if (!match) return 0;
  text = match[0];
  if (text.includes('.') && text.includes(',')) text = text.replace(/\./g, '').replace(',', '.');
  else if (text.includes(',') && !text.includes('.')) text = text.replace(',', '.');
  else if (text.includes('.') && text.split('.').at(-1)?.length === 3) text = text.replace(/\./g, '');
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : 0;
};

const parseDate = (value: unknown): Date | null => {
  const raw = String(value || '').trim();
  if (!raw) return null;

  const direct = new Date(raw);
  if (!Number.isNaN(direct.getTime())) return direct;

  const match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (!match) return null;
  const [, d, m, y, hh = '0', mm = '0'] = match;
  const fullYear = y.length === 2 ? `20${y}` : y;
  const parsed = new Date(Number(fullYear), Number(m) - 1, Number(d), Number(hh), Number(mm));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const daysSince = (date: Date | null) => {
  if (!date) return null;
  return Math.floor((Date.now() - date.getTime()) / 86400000);
};

const leadCourse = (lead: LeadRow) =>
  String(lead.curso_final || lead.curso_etiqueta || lead.curso_interesse || 'Nao informado').trim() || 'Nao informado';

const uniqueOwners = (values: unknown[]) => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values.flatMap(splitValues)) {
    const key = normalize(value);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
};

const leadOwner = (lead: LeadRow) => {
  const owners = uniqueOwners([lead.responsavel_closer, lead.responsavel_sdr, lead.responsavel]);
  return owners.join(', ');
};

const leadToSummary = (lead: LeadRow, project: ProjectName) => {
  const updatedAt = parseDate(lead.data_atualizacao);
  return {
    cardId: String(lead.card_id || ''),
    project,
    name: String(lead.nome_lead || 'Sem nome'),
    stage: String(lead.etapa_atual || 'Sem etapa'),
    owner: leadOwner(lead),
    course: leadCourse(lead),
    origin: String(lead.origem_lead || lead.campanha_de_origem || 'Nao informado'),
    campaign: String(lead.campanha_de_origem || lead.utm_campaign || lead.campanha || 'Nao informado'),
    adset: String(lead.conjunto_anuncios || lead.conjunto_nome || 'Nao informado'),
    city: String(lead.cidade || ''),
    createdAt: parseDate(lead.data_criacao)?.toISOString() || null,
    updatedAt: updatedAt?.toISOString() || null,
    daysSinceUpdate: daysSince(updatedAt),
    meetingAt: parseDate(lead.data_reuniao || lead.data_reuniao_visita)?.toISOString() || null,
    isScheduled: isScheduled(lead),
    isRealized: isRealized(lead),
    isWon: isWon(lead),
    isLost: isLost(lead),
    value: parseMoney(lead.valor_venda || lead.valor_negociado),
  };
};

async function fetchProfile(userId: string): Promise<ProfileRow | null> {
  const supabase = getSupabaseServiceClient();
  const full = await supabase
    .from('profiles')
    .select('id,email,name,display_name,pipefy_responsible_aliases')
    .eq('id', userId)
    .maybeSingle();

  if (!full.error) return full.data as ProfileRow | null;

  const fallback = await supabase
    .from('profiles')
    .select('id,email,name,display_name')
    .eq('id', userId)
    .maybeSingle();
  if (fallback.error) throw fallback.error;
  return fallback.data as ProfileRow | null;
}

function buildStats(leads: ReturnType<typeof leadToSummary>[]) {
  const scheduled = leads.filter((lead) => lead.isScheduled).length;
  const realized = leads.filter((lead) => lead.isRealized).length;
  const won = leads.filter((lead) => lead.isWon).length;
  const active = leads.filter((lead) => !lead.isWon && !lead.isLost).length;
  const stale = leads.filter((lead) => !lead.isWon && !lead.isLost && (lead.daysSinceUpdate ?? 0) >= 7).length;
  const revenue = leads.filter((lead) => lead.isWon).reduce((sum, lead) => sum + lead.value, 0);

  return {
    total: leads.length,
    active,
    scheduled,
    realized,
    won,
    lost: leads.filter((lead) => lead.isLost).length,
    stale,
    revenue,
    scheduleRate: leads.length > 0 ? scheduled / leads.length : 0,
    winRate: leads.length > 0 ? won / leads.length : 0,
  };
}

function summarizePersonalGoToRows(rows: any[], aliases: string[], mappings: any[]) {
  const aliasSet = new Set(aliases.map(normalize).filter(Boolean));
  const userKeys = new Set(mappings.map((mapping) => normalize(mapping.goto_user_key)).filter(Boolean));
  const lineIds = new Set(mappings.map((mapping) => normalize(mapping.line_id)).filter(Boolean));
  const hasMappings = userKeys.size > 0 || lineIds.size > 0;

  const rowMatches = (row: any) => {
    if (hasMappings) {
      const rowUserKeys = [row.primary_user_key, row.caller_user_key].map(normalize).filter(Boolean);
      const rowLineIds = [row.primary_line_id, row.caller_line_id].map(normalize).filter(Boolean);
      if (rowUserKeys.some((key) => userKeys.has(key)) || rowLineIds.some((id) => lineIds.has(id))) return true;
    }

    const participants = Array.isArray(row.participants_json) ? row.participants_json : [];
    const values = [
      row.primary_operator_name,
      row.caller_name,
      row.caller_number,
      ...(participants.flatMap((participant: any) => [
        participant?.name,
        participant?.displayName,
        participant?.number,
        participant?.type?.name,
        participant?.type?.extensionNumber,
      ])),
    ];
    return values.some((value) => aliasSet.has(normalize(value)));
  };

  const matched = rows.filter(rowMatches);
  const totalDuration = matched.reduce((sum, row) => sum + Number(row.duration_seconds || 0), 0);
  const inbound = matched.filter((row) => normalize(row.direction).includes('inbound')).length;
  const outbound = matched.filter((row) => normalize(row.direction).includes('outbound')).length;
  const answered = matched.filter((row) => row.call_answered && normalize(row.caller_outcome) !== 'missed').length;

  return {
    total: matched.length,
    inbound,
    outbound,
    answered,
    totalDuration,
    avgDuration: matched.length > 0 ? Math.floor(totalDuration / matched.length) : 0,
    recent: matched
      .sort((a, b) => String(b.call_created || '').localeCompare(String(a.call_created || '')))
      .slice(0, 8)
      .map((row) => ({
        id: String(row.conversation_space_id || ''),
        startedAt: row.call_created || null,
        endedAt: row.call_ended || null,
        durationSeconds: Number(row.duration_seconds || 0),
        direction: String(row.direction || '—'),
        result: String(row.caller_outcome || 'Sem status'),
        participants: String(row.primary_external_number || row.caller_number || row.primary_operator_name || '—'),
      })),
  };
}

export async function GET(request: NextRequest) {
  const session = getAppSession(request);
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });

  try {
    const supabase = getSupabaseServiceClient();
    const profile = await fetchProfile(session.id);
    const profileEmail = normalize(profile?.email || session.email);
    const aliases = (profile?.pipefy_responsible_aliases || [])
      .map((alias) => normalize(alias))
      .filter(Boolean);
    const aliasSet = new Set(aliases);

    const [extensaoResult, vestibularResult, integration, gotoIntegration] = await Promise.all([
      supabase.from('pipefy_leads_extensao').select('*').limit(10000),
      supabase.from('pipefy_leads_vestibular').select('*').limit(10000),
      getGoogleIntegration(session.id),
      getGoToIntegration(session.id),
    ]);

    if (extensaoResult.error) throw extensaoResult.error;
    if (vestibularResult.error) throw vestibularResult.error;

    const extensao = ((extensaoResult.data || []) as LeadRow[]).filter((lead) =>
      leadMatchesVisibleOwner(
        [lead.responsavel_sdr, lead.responsavel_closer],
        [lead.responsavel_sdr_email, lead.responsavel_closer_email],
        profileEmail,
        aliasSet,
      )
    );
    const vestibular = ((vestibularResult.data || []) as LeadRow[]).filter((lead) =>
      leadMatchesVisibleOwner([lead.responsavel], [lead.responsavel_email], profileEmail, aliasSet)
    );
    const extensaoSummaries = extensao.map((lead) => leadToSummary(lead, 'Extensão'));
    const vestibularSummaries = vestibular.map((lead) => leadToSummary(lead, 'Vestibular'));
    const leadSummaries = [...extensaoSummaries, ...vestibularSummaries];
    const now = new Date();
    const timeMax = new Date(now.getTime() + 14 * 86400000);
    const upcomingLeadMeetings = leadSummaries
      .filter((lead) => {
        if (!lead.meetingAt) return false;
        const date = new Date(lead.meetingAt);
        return date >= now && date <= timeMax;
      })
      .sort((a, b) => String(a.meetingAt).localeCompare(String(b.meetingAt)))
      .slice(0, 12);

    const stageMap = new Map<string, number>();
    for (const lead of leadSummaries) {
      stageMap.set(lead.stage, (stageMap.get(lead.stage) || 0) + 1);
    }

    let calendarEvents: unknown[] = [];
    let calendarStatus: 'connected' | 'disconnected' | 'needs_reconnect' = integration?.connected ? 'connected' : 'disconnected';
    if (integration?.connected) {
      const accessToken = await getValidGoogleAccessToken(session.id, integration.config);
      if (accessToken) {
        calendarEvents = await fetchPrimaryCalendarEvents(accessToken, now, timeMax);
      } else {
        calendarStatus = 'needs_reconnect';
      }
    }

    const gotoEmptySummary: ReturnType<typeof summarizePersonalGoToRows> = {
      total: 0,
      inbound: 0,
      outbound: 0,
      answered: 0,
      totalDuration: 0,
      avgDuration: 0,
      recent: [],
    };
    let gotoSummary = gotoEmptySummary;
    let gotoError: string | null = null;
    const gotoStatus: 'connected' | 'disconnected' | 'needs_reconnect' = gotoIntegration?.connected ? 'connected' : 'disconnected';
    if (gotoIntegration?.connected) {
      try {
        const callTimeMin = new Date(now.getTime() - 14 * 86400000);
        const [mappingResult, callsResult] = await Promise.all([
          supabase
            .from('goto_operator_mappings')
            .select('goto_user_key,goto_user_id,line_id,extension_number,display_name,sector')
            .eq('profile_id', session.id)
            .eq('active', true),
          supabase
            .from('goto_calls')
            .select('conversation_space_id,call_created,call_answered,call_ended,duration_seconds,direction,caller_outcome,caller_name,caller_number,primary_operator_name,primary_external_number,primary_user_key,caller_user_key,primary_line_id,caller_line_id,participants_json')
            .gte('call_created', callTimeMin.toISOString())
            .lte('call_created', now.toISOString())
            .order('call_created', { ascending: false })
            .limit(5000),
        ]);
        if (mappingResult.error) throw mappingResult.error;
        if (callsResult.error) throw callsResult.error;
        const personalAliases = [
          profile?.email || session.email,
          session.email,
          profile?.name || '',
          profile?.display_name || '',
          ...(profile?.pipefy_responsible_aliases || []),
        ];
        gotoSummary = summarizePersonalGoToRows(callsResult.data || [], personalAliases, mappingResult.data || []);
      } catch (error) {
        gotoError = error instanceof Error ? error.message : String(error);
      }
    }

    return NextResponse.json({
      ok: true,
      profile: {
        id: session.id,
        email: profile?.email || session.email,
        name: profile?.display_name || profile?.name || session.email,
        aliases: profile?.pipefy_responsible_aliases || [],
        matchEmail: profile?.email || session.email,
        usesAliasFallback: aliases.length > 0,
      },
      google: {
        status: calendarStatus,
        email: integration?.config.google_email || null,
        updatedAt: integration?.updatedAt || null,
      },
      goto: {
        status: gotoStatus,
        accountName: gotoIntegration?.config.account_name || null,
        principal: gotoIntegration?.config.principal || null,
        updatedAt: gotoIntegration?.updatedAt || null,
        error: gotoError,
        ...gotoSummary,
      },
      range: {
        days: 14,
        timeMin: now.toISOString(),
        timeMax: timeMax.toISOString(),
      },
      stats: buildStats(leadSummaries),
      byProject: {
        extensao: buildStats(extensaoSummaries),
        vestibular: buildStats(vestibularSummaries),
      },
      stages: Array.from(stageMap.entries())
        .map(([stage, count]) => ({ stage, count }))
        .sort((a, b) => b.count - a.count),
      calendarEvents,
      upcomingLeadMeetings,
      staleLeads: leadSummaries
        .filter((lead) => !lead.isWon && !lead.isLost && (lead.daysSinceUpdate ?? 0) >= 7)
        .sort((a, b) => (b.daysSinceUpdate || 0) - (a.daysSinceUpdate || 0))
        .slice(0, 12),
      leads: leadSummaries
        .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    await writeAuditLog({
      request,
      actor: session,
      eventType: 'data',
      eventArea: 'minhas_informacoes',
      eventAction: 'load',
      status: 'failure',
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: 'Falha ao carregar Minhas Informações' }, { status: 500 });
  }
}
