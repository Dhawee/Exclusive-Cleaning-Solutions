import { Response } from "express";
import { PoolClient } from "pg";
import { query } from "../config/database";

interface SseClient {
  id: string;
  adminId: string;
  res: Response;
}

const sseClients = new Map<string, SseClient>();

export function registerSseClient(clientId: string, adminId: string, res: Response): void {
  sseClients.set(clientId, { id: clientId, adminId, res });
}

export function unregisterSseClient(clientId: string): void {
  sseClients.delete(clientId);
}

export function broadcastAdminEvent(eventName: string, payload: unknown, targetAdminId?: string | null): void {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients.values()) {
    if (!targetAdminId || client.adminId === targetAdminId) {
      try {
        client.res.write(data);
      } catch {
        sseClients.delete(client.id);
      }
    }
  }
}

export interface CreateNotificationInput {
  recipientAdminId?: string | null;
  type: string;
  title: string;
  body: string;
  recordType?: string | null;
  recordId?: string | null;
  customerId?: string | null;
  dedupeKey?: string | null;
}

export async function createNotificationInTx(
  client: Pick<PoolClient, "query">,
  input: CreateNotificationInput
): Promise<Record<string, unknown> | null> {
  const res = await client.query(
    `INSERT INTO public.notifications (
      recipient_admin_id, type, title, body, record_type, record_id, customer_id, dedupe_key
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
    RETURNING *`,
    [
      input.recipientAdminId || null,
      input.type,
      input.title,
      input.body,
      input.recordType || null,
      input.recordId || null,
      input.customerId || null,
      input.dedupeKey || null,
    ]
  );

  return res.rows[0] || null;
}

export async function createNotification(input: CreateNotificationInput): Promise<void> {
  try {
    const res = await query(
      `INSERT INTO public.notifications (
        recipient_admin_id, type, title, body, record_type, record_id, customer_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *`,
      [
        input.recipientAdminId || null,
        input.type,
        input.title,
        input.body,
        input.recordType || null,
        input.recordId || null,
        input.customerId || null,
      ]
    );

    const notification = res.rows[0];
    if (notification) {
      broadcastAdminEvent("notification", notification, input.recipientAdminId || null);
    }
  } catch (error) {
    console.error("[NotificationService] Failed to create notification:", error);
  }
}
