import { query } from "../config/database";

export interface AuditLogInput {
  adminId?: string | null;
  actorEmail?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  resourceReference?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
  status?: "success" | "failure" | "denied";
}

export async function recordAuditLog(input: AuditLogInput): Promise<void> {
  try {
    let ref = input.resourceReference || null;
    if (!ref && input.details) {
      const candidate =
        input.details.referenceCode ||
        input.details.targetEmail ||
        input.details.customerEmail;
      if (typeof candidate === "string" && candidate.trim()) {
        ref = candidate.trim();
      }
    }

    await query(
      `INSERT INTO public.audit_logs (
        admin_id, actor_email, action, resource_type, resource_id, resource_reference, details, ip_address, user_agent, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10)`,
      [
        input.adminId || null,
        input.actorEmail || null,
        input.action,
        input.resourceType,
        input.resourceId || null,
        ref,
        JSON.stringify(input.details || {}),
        input.ipAddress || null,
        input.userAgent || null,
        input.status || "success",
      ]
    );
  } catch (error) {
    console.error("[AuditService] Failed to persist audit log:", error);
  }
}
