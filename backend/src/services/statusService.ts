import { PoolClient } from "pg";
import { query, withTransaction } from "../config/database";
import { AppError } from "../middleware/errorHandler";

export type RecordType = "quote" | "booking" | "message" | "service";

export async function validateStatusCode(
  recordType: RecordType,
  statusCode: string,
  client?: PoolClient
): Promise<{ code: string; label: string }> {
  const exec = client ? client.query.bind(client) : query;
  const res = await exec<{ code: string; label: string; is_active: boolean }>(
    `SELECT code, label, is_active FROM public.request_statuses
     WHERE record_type = $1 AND code = $2`,
    [recordType, statusCode]
  );

  const row = res.rows[0];
  if (!row) {
    throw new AppError(`Invalid status '${statusCode}' for ${recordType}.`, 400, "INVALID_STATUS");
  }
  if (!row.is_active) {
    throw new AppError(`Status '${row.label}' is deactivated and cannot be assigned.`, 400, "INACTIVE_STATUS");
  }
  return { code: row.code, label: row.label };
}

export async function recordStatusHistory(
  params: {
    recordType: RecordType;
    recordId: string;
    customerId?: string | null;
    previousStatus?: string | null;
    newStatus: string;
    changedByAdminId?: string | null;
    changedByLabel?: string;
    reasonNote?: string | null;
  },
  client?: PoolClient
): Promise<void> {
  const exec = client ? client.query.bind(client) : query;
  await exec(
    `INSERT INTO public.status_history (
      record_type, record_id, customer_id, previous_status, new_status,
      changed_by_admin_id, changed_by_label, reason_note
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      params.recordType,
      params.recordId,
      params.customerId || null,
      params.previousStatus || null,
      params.newStatus,
      params.changedByAdminId || null,
      params.changedByLabel || "System",
      params.reasonNote || null,
    ]
  );
}

export async function updateEntityStatus(params: {
  recordType: RecordType;
  recordId: string;
  newStatus: string;
  changedByAdminId: string;
  changedByLabel: string;
  reasonNote?: string;
}): Promise<{ previousStatus: string; newStatus: string; customerId: string | null; label: string }> {
  return withTransaction(async (client) => {
    const validated = await validateStatusCode(params.recordType, params.newStatus, client);

    let table: string;
    let column = "status";
    if (params.recordType === "quote") table = "public.quote_requests";
    else if (params.recordType === "booking") table = "public.bookings";
    else if (params.recordType === "message") table = "public.conversations";
    else {
      table = "public.bookings";
      column = "service_job_status";
    }

    const existing = await client.query<{ current_status: string; customer_id: string | null }>(
      `SELECT ${column} AS current_status, customer_id FROM ${table} WHERE id = $1 FOR UPDATE`,
      [params.recordId]
    );

    if (existing.rows.length === 0) {
      throw new AppError("Record not found.", 404, "NOT_FOUND");
    }

    const previousStatus = existing.rows[0].current_status;
    const customerId = existing.rows[0].customer_id;

    await client.query(`UPDATE ${table} SET ${column} = $1 WHERE id = $2`, [
      validated.code,
      params.recordId,
    ]);

    await recordStatusHistory(
      {
        recordType: params.recordType,
        recordId: params.recordId,
        customerId,
        previousStatus,
        newStatus: validated.code,
        changedByAdminId: params.changedByAdminId,
        changedByLabel: params.changedByLabel,
        reasonNote: params.reasonNote,
      },
      client
    );

    return {
      previousStatus,
      newStatus: validated.code,
      customerId,
      label: validated.label,
    };
  });
}
