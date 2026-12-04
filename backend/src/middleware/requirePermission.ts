import { NextFunction, Request, Response } from "express";
import { recordAuditLog } from "../services/auditService";

export function requirePermission(...requiredPermissions: string[]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const admin = req.admin;
    if (!admin) {
      res.status(401).json({ success: false, message: "Authentication required." });
      return;
    }

    if (admin.isMainAdmin) {
      next();
      return;
    }

    const hasAll = requiredPermissions.every((perm) => admin.permissions.has(perm));
    if (!hasAll) {
      await recordAuditLog({
        adminId: admin.id,
        actorEmail: admin.email,
        action: "permission_denied",
        resourceType: "endpoint",
        resourceId: `${req.method} ${req.originalUrl}`,
        details: { requiredPermissions },
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
        status: "denied",
      }).catch(() => {});

      res.status(403).json({
        success: false,
        message: "You do not have permission to perform this action.",
        missingPermissions: requiredPermissions.filter((p) => !admin.permissions.has(p)),
      });
      return;
    }

    next();
  };
}

export function requireAnyPermission(...permissions: string[]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const admin = req.admin;
    if (!admin) {
      res.status(401).json({ success: false, message: "Authentication required." });
      return;
    }
    if (admin.isMainAdmin || permissions.some((perm) => admin.permissions.has(perm))) {
      next();
      return;
    }
    await recordAuditLog({
      adminId: admin.id,
      actorEmail: admin.email,
      action: "permission_denied",
      resourceType: "endpoint",
      resourceId: `${req.method} ${req.originalUrl}`,
      details: { anyOfPermissions: permissions },
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
      status: "denied",
    }).catch(() => {});

    res.status(403).json({
      success: false,
      message: "You do not have permission to access this resource.",
    });
  };
}

export function requireMainAdmin(req: Request, res: Response, next: NextFunction): void {
  const admin = req.admin;
  if (!admin) {
    res.status(401).json({ success: false, message: "Authentication required." });
    return;
  }
  if (!admin.isMainAdmin) {
    res.status(403).json({
      success: false,
      message: "Only the Main Administrator can perform this operation.",
    });
    return;
  }
  next();
}
