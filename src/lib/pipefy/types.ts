export interface PipefyPageInfo {
  hasNextPage: boolean;
  endCursor: string | null;
}

export interface PipefyPhase {
  name: string;
}

export interface PipefyAssignee {
  name: string;
  email?: string;
}

export interface PipefyLabel {
  name: string;
}

export interface PipefyField {
  name: string;
  value: string | null;
}

export interface PipefyCard {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  current_phase: PipefyPhase;
  assignees: PipefyAssignee[];
  labels: PipefyLabel[];
  fields: PipefyField[];
  pipe?: { name: string };
  // Historical tracking from spreadsheet
  history?: string;
  passed_scheduled?: boolean;
  passed_realized?: boolean;
  confirmed_sale?: boolean;
  // Novos campos
  valor_negociado?: string;
  campanha_de_origem?: string;
  conjunto_anuncios?: string;
  cidade?: string;
  qtd_tentativas?: number;
  motivo_perda?: string;
  lead_atendeu?: string;
  tipo_visita?: string;
  responsavel_fechamento?: string;
  segmento?: string;
  etiquetas?: string;
  phases_history_json?: string;
}

export interface PipefyCardsPage {
  pageInfo: PipefyPageInfo;
  edges: { node: PipefyCard }[];
}
