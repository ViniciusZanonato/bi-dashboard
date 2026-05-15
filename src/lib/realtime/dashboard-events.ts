export const DASHBOARD_REALTIME_CHANNEL = 'bi-site-pipefy-leads';

export const DASHBOARD_REALTIME_EVENTS = [
  'lead_change',
  'tv_settings_change',
  'profile_change',
  'goto_change',
  'meta_change',
  'contract_change',
] as const;

export type DashboardRealtimeEvent = typeof DASHBOARD_REALTIME_EVENTS[number];
