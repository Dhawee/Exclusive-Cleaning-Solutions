import { PoolClient } from "pg";
import { query } from "../config/database";

export type HandlerRecordType = "quote" | "booking" | "conversation";

export async function recordRequestHandler(
  params: {
    recordType: HandlerRecordType;
    recordId: string;
    adminId: string | null;
    adminName: string;
    actionSummary?: string;
  },
  client?: PoolClient
): Promise<void> {
  const exec = client ? client.query.bind(client) : query;
  const summary = params.actionSummary || "Attended to request";

  await exec(
    `INSERT INTO public.request_handlers (record_type, record_id, admin_id, admin_name, action_summary)
     VALUES ($1, $2, $3, $4, $5)`,
    [params.recordType, params.recordId, params.adminId, params.adminName, summary]
  );

  const table =
    params.recordType === "quote"
      ? "public.quote_requests"
      : params.recordType === "booking"
        ? "public.bookings"
        : "public.conversations";

  await exec(
    `UPDATE ${table}
     SET last_handled_by_admin_id = $2,
         last_handled_by_name = $3,
         last_handled_at = NOW()
     WHERE id = $1`,
    [params.recordId, params.adminId, params.adminName]
  );
}

export async function getRequestHandlers(recordType: HandlerRecordType, recordId: string) {
  const res = await query<{
    id: string;
    admin_id: string | null;
    admin_name: string;
    action_summary: string;
    created_at: Date;
  }>(
    `SELECT id, admin_id, admin_name, action_summary, created_at
     FROM public.request_handlers
     WHERE record_type = $1 AND record_id = $2
     ORDER BY created_at DESC`,
    [recordType, recordId]
  );
  return res.rows;
}
