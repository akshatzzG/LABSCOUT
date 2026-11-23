/**
 * notification-outbox-drain
 *
 * Service-role-only Edge Function. Claims a batch of pending email rows with
 * `claim_notification_outbox()` (row locks live in Postgres) and delivers them
 * through Resend. Delivery is intentionally outside the booking transaction:
 * a booking never fails because an email provider is down.
 *
 * Required secrets:
 *   RESEND_API_KEY   - Resend API key
 *   EMAIL_FROM       - verified sender, e.g. "LabScout <no-reply@labscout.in>"
 *
 * SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected by Supabase. The
 * service-role key is read only on the server and is never sent to a browser.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type OutboxRow = {
  id: number;
  recipient: string;
  subject: string | null;
  body: string;
  notification_type: string;
};

type ResendResponse = {
  id?: string;
  message?: string;
  name?: string;
};

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

Deno.serve(async (req: Request): Promise<Response> => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const resendKey = Deno.env.get('RESEND_API_KEY');
  const emailFrom = Deno.env.get('EMAIL_FROM');

  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: 'SERVER_MISCONFIGURED', detail: 'Supabase env missing' }, 500);
  }

  // Explicit check as well as verify_jwt in config.toml: this endpoint must
  // never be callable by an anonymous browser request.
  if (req.headers.get('authorization') !== `Bearer ${serviceRoleKey}`) {
    return json({ error: 'FORBIDDEN' }, 403);
  }

  if (!resendKey || !emailFrom) {
    return json(
      {
        error: 'SERVER_MISCONFIGURED',
        detail: 'RESEND_API_KEY and EMAIL_FROM must be set',
      },
      503,
    );
  }

  let limit = 20;
  if (req.method === 'POST') {
    const raw = await req.json().catch(() => ({}));
    if (typeof raw?.limit === 'number') {
      limit = Math.min(50, Math.max(1, Math.floor(raw.limit)));
    }
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.rpc('claim_notification_outbox', {
    p_limit: limit,
  });

  if (error) {
    return json({ error: 'OUTBOX_CLAIM_FAILED', detail: error.message }, 500);
  }

  const rows = (data ?? []) as OutboxRow[];
  let sent = 0;
  let failed = 0;

  for (const row of rows) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${resendKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: row.recipient,
          subject: row.subject || 'LabScout notification',
          text: row.body,
        }),
      });

      const result = (await response.json().catch(() => ({}))) as ResendResponse;

      if (!response.ok) {
        throw new Error(result.message || result.name || `Resend ${response.status}`);
      }

      const mark = await supabase.rpc('mark_notification_outbox_sent', {
        p_id: row.id,
        p_provider_id: result.id ?? null,
      });
      if (mark.error) throw new Error(mark.error.message);

      sent += 1;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'delivery failed';
      await supabase.rpc('mark_notification_outbox_failed', {
        p_id: row.id,
        p_error: message,
      });
      failed += 1;
    }
  }

  return json({ claimed: rows.length, sent, failed });
});
