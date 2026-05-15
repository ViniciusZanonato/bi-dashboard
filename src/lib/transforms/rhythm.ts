import { PipefyCard } from '../pipefy/types';
import { DailyRhythm } from '../../types/dashboard';
import { isPhase, isPhaseOneOf, CLOSER_PHASES, CLOSER_DOWNSTREAM_PHASES, SDR_PHASES, VESTIBULAR_PHASES } from './normalize';

function getTodayBR(): string {
  const options: Intl.DateTimeFormatOptions = {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  };
  return new Intl.DateTimeFormat('pt-BR', options).format(new Date());
}

function isToday(dateStr: string): boolean {
  if (!dateStr) return false;
  const today = getTodayBR();
  if (dateStr.includes('-')) {
    const [y, m, d] = dateStr.slice(0, 10).split('-');
    const isoAsBr = `${d}/${m}/${y}`;
    return isoAsBr === today;
  }
  return dateStr.slice(0, 10) === today;
}

export function buildDailyRhythm(
  sdrCards: PipefyCard[],
  closerCards: PipefyCard[],
  setor: string = 'extensao'
): DailyRhythm {
  const brDate = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

  let meetingsDone = 0;
  let meetingsScheduled = 0;
  let noShows = 0;
  let closedToday = 0;

  const allCards = [...sdrCards, ...closerCards];

  if (setor === 'vestibular') {
    // Para Vestibular: 
    // meetingsDone -> Contatos em andamento hoje
    meetingsDone = allCards.filter(
      (c) => isToday(c.updated_at) && c.current_phase.name.toLowerCase().includes('andamento')
    ).length;

    // meetingsScheduled -> Agendados hoje
    meetingsScheduled = allCards.filter(
      (c) => isToday(c.updated_at) && isPhase(c.current_phase.name, VESTIBULAR_PHASES.AGENDADO)
    ).length;

    // closedToday -> Matrículas hoje
    closedToday = allCards.filter(
      (c) => isToday(c.updated_at) && isPhase(c.current_phase.name, VESTIBULAR_PHASES.MATRICULA)
    ).length;

  } else {
    // Extensão (SDR/Closer)
    meetingsDone = closerCards.filter(
      (c) => isToday(c.updated_at) && isPhaseOneOf(c.current_phase.name, CLOSER_DOWNSTREAM_PHASES)
    ).length;

    const schedSDR = sdrCards.filter(c => isToday(c.updated_at) && isPhase(c.current_phase.name, SDR_PHASES.REUNIAO_AGENDADA)).length;
    const schedCloser = closerCards.filter(c => isToday(c.updated_at) && isPhase(c.current_phase.name, CLOSER_PHASES.REUNIAO_AGENDADA)).length;
    meetingsScheduled = schedSDR + schedCloser;

    noShows = closerCards.filter(
      (c) => isToday(c.updated_at) && isPhase(c.current_phase.name, CLOSER_PHASES.NO_SHOW)
    ).length;

    closedToday = allCards.filter(
      (c) => c.confirmed_sale && isToday(c.updated_at)
    ).length;
  }

  const totalNewLeads = allCards.filter((c) => isToday(c.created_at)).length;

  return {
    date: brDate,
    meetingsDone,
    meetingsScheduled,
    noShows,
    newLeads: totalNewLeads,
    closedToday,
  };
}
