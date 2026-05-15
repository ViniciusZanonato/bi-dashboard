import 'server-only';

import { getSupabaseServiceClient } from '@/lib/supabase/server';
import { DASHBOARD_REALTIME_CHANNEL, type DashboardRealtimeEvent } from './dashboard-events';

interface DashboardRealtimePayload {
  area: string;
  scope?: string | null;
  targetId?: string | null;
  action?: string | null;
  metadata?: Record<string, unknown>;
}

const LEGACY_EVENT: DashboardRealtimeEvent = 'lead_change';

async function sendDashboardRealtimeEvent(event: DashboardRealtimeEvent, payload: DashboardRealtimePayload) {
  const supabase = getSupabaseServiceClient();
  const channel = supabase.channel(DASHBOARD_REALTIME_CHANNEL, {
    config: { broadcast: { ack: true } },
  });

  try {
    const response = await channel.send({
      type: 'broadcast',
      event,
      payload: {
        ...payload,
        event,
        changedAt: new Date().toISOString(),
      },
    });

    if (response !== 'ok') {
      console.warn(`[realtime] broadcast ${event} retornou ${String(response)}`);
    }
  } finally {
    await supabase.removeChannel(channel);
  }
}

export async function broadcastDashboardChange(event: DashboardRealtimeEvent, payload: DashboardRealtimePayload) {
  const events = event === LEGACY_EVENT ? [event] : [event, LEGACY_EVENT];

  try {
    await Promise.all(events.map((item) => sendDashboardRealtimeEvent(item, payload)));
  } catch (error) {
    console.warn('[realtime] falha ao emitir broadcast:', error instanceof Error ? error.message : String(error));
  }
}
