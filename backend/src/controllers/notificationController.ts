import crypto from "crypto";
import { NextFunction, Request, Response } from "express";
import { query } from "../config/database";
import { registerSseClient, unregisterSseClient } from "../services/notificationService";
import { softDeleteByType } from "./trashController";

export async function listNotifications(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const admin = req.admin!;
    const unreadOnly = req.query.unreadOnly === "true";

    const result = await query(
      `SELECT * FROM public.notifications
       WHERE deleted_at IS NULL
         AND (recipient_admin_id IS NULL OR recipient_admin_id = $1)
       ${unreadOnly ? "AND is_read = FALSE" : ""}
       ORDER BY created_at DESC
       LIMIT 100`,
      [admin.id]
    );

    const unreadCountRes = await query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM public.notifications
       WHERE deleted_at IS NULL AND (recipient_admin_id IS NULL OR recipient_admin_id = $1) AND is_read = FALSE`,
      [admin.id]
    );

    res.json({
      success: true,
      notifications: result.rows,
      unreadCount: Number(unreadCountRes.rows[0]?.cnt || 0),
    });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationRead(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    const updated = await query<{ id: string }>(
      `UPDATE public.notifications SET is_read = TRUE, read_at = NOW()
       WHERE id = $1 AND deleted_at IS NULL AND (recipient_admin_id IS NULL OR recipient_admin_id = $2)
       RETURNING id`,
      [id, req.admin!.id]
    );
    if (!updated.rows[0]) {
      res.status(404).json({
        success: false,
        message: "This notification is no longer available or has been moved to Trash.",
      });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function markAllNotificationsRead(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await query(
      `UPDATE public.notifications SET is_read = TRUE, read_at = NOW()
       WHERE deleted_at IS NULL AND is_read = FALSE AND (recipient_admin_id IS NULL OR recipient_admin_id = $1)`,
      [req.admin!.id]
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function deleteNotification(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = String(req.params.id);
    await softDeleteByType("notification", id, req);
    res.json({ success: true, message: "Notification moved to Trash." });
  } catch (err) {
    next(err);
  }
}

export function streamAdminEvents(req: Request, res: Response): void {
  const admin = req.admin!;
  const clientId = crypto.randomUUID();

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  registerSseClient(clientId, admin.id, res);
  res.write(`event: connected\ndata: ${JSON.stringify({ adminId: admin.id, timestamp: new Date().toISOString() })}\n\n`);

  const heartbeat = setInterval(() => {
    res.write(`event: ping\ndata: {}\n\n`);
  }, 25000);

  req.on("close", () => {
    clearInterval(heartbeat);
    unregisterSseClient(clientId);
  });
}
