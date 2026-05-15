import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import webpush, { type PushSubscription } from 'web-push';
import { resolveProfileAccess } from '@/lib/access-control';

type SupabaseLike = SupabaseClient;

interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface ContractNotificationPayload {
  cardId: string;
  title: string;
  body: string;
  url: string;
  contractUrl?: string;
}

const readEnv = (...keys: string[]) => {
  for (const key of keys) {
    const value = String(process.env[key] || '').trim();
    if (value) return value;
  }
  return '';
};

export function configureWebPush() {
  const subject = readEnv('VAPID_SUBJECT') || 'mailto:admin@localhost';
  const publicKey = readEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'VAPID_PUBLIC_KEY');
  const privateKey = readEnv('VAPID_PRIVATE_KEY');

  if (!publicKey || !privateKey) {
    throw new Error('VAPID keys ausentes.');
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);
}

export function hashContractValue(value: string) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

async function getContractDashboardUserIds(supabase: SupabaseLike) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id,email,role,function_key,function_name,dashboard_permissions,can_manage_users,active')
    .eq('active', true);

  if (error) throw new Error(`Supabase profiles select error: ${error.message}`);

  return new Set(
    (data || [])
      .filter((profile: Record<string, unknown>) => resolveProfileAccess(profile).dashboards.includes('contratos'))
      .map((profile: Record<string, unknown>) => String(profile.id))
      .filter(Boolean),
  );
}

async function disableSubscription(supabase: SupabaseLike, row: PushSubscriptionRow, reason: string) {
  await supabase
    .from('web_push_subscriptions')
    .update({ enabled: false, disabled_reason: reason, updated_at: new Date().toISOString() })
    .eq('id', row.id);
}

export async function sendContractPushNotification(
  supabase: SupabaseLike,
  payload: ContractNotificationPayload,
) {
  configureWebPush();

  const allowedUserIds = await getContractDashboardUserIds(supabase);
  if (allowedUserIds.size === 0) return { sent: 0, failed: 0 };

  const { data, error } = await supabase
    .from('web_push_subscriptions')
    .select('id,user_id,endpoint,p256dh,auth')
    .eq('enabled', true);

  if (error) throw new Error(`Supabase web_push_subscriptions select error: ${error.message}`);

  const rows = ((data || []) as PushSubscriptionRow[]).filter((row) => allowedUserIds.has(String(row.user_id)));
  let sent = 0;
  let failed = 0;

  await Promise.all(rows.map(async (row) => {
    const subscription: PushSubscription = {
      endpoint: row.endpoint,
      keys: { p256dh: row.p256dh, auth: row.auth },
    };

    try {
      await webpush.sendNotification(subscription, JSON.stringify(payload), { TTL: 60 * 60 * 6 });
      sent += 1;
    } catch (error) {
      failed += 1;
      const statusCode = Number((error as { statusCode?: number }).statusCode || 0);
      if (statusCode === 404 || statusCode === 410) {
        await disableSubscription(supabase, row, `push_${statusCode}`);
      }
    }
  }));

  return { sent, failed };
}
