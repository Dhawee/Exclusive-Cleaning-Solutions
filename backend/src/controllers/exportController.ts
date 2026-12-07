import { NextFunction, Request, Response } from "express";
import { query } from "../config/database";
import { AppError } from "../middleware/errorHandler";
import { recordAuditLog } from "../services/auditService";
import {
  ExportColumn,
  ExportFormat,
  generateCsvBuffer,
  generatePdfBuffer,
  generateXlsxBuffer,
  logExportRecord,
} from "../services/exportService";
import { buildBookingFilterQuery } from "./bookingController";
import { buildCustomerFilterQuery } from "./customerController";
import { buildQuoteFilterQuery } from "./quoteController";

function assertDatasetPermission(req: Request, dataset: string) {
  const admin = req.admin!;
  if (admin.isMainAdmin) return;
  const map: Record<string, string[]> = {
    customers: ["customers.export", "reports.export"],
    quotes: ["quotes.export", "reports.export"],
    bookings: ["bookings.export", "reports.export"],
    communications: ["reports.export", "communications.history"],
  };
  const allowed = map[dataset] || ["reports.export"];
  if (!allowed.some((p) => admin.permissions.has(p))) {
    throw new AppError("You do not have permission to export this dataset.", 403);
  }
}

export async function exportData(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const dataset = String(req.params.dataset);
    const format = (typeof req.query.format === "string" ? req.query.format : "csv") as ExportFormat;
    const recordId = typeof req.query.id === "string" ? req.query.id.trim() : "";
    const idsParam = typeof req.query.ids === "string" ? req.query.ids.split(",").map((s) => s.trim()).filter(Boolean) : [];

    if (!["csv", "xlsx", "pdf"].includes(format)) {
      throw new AppError("Unsupported export format. Use csv, xlsx, or pdf.", 400);
    }

    assertDatasetPermission(req, dataset);

    let columns: ExportColumn[] = [];
    let rows: Record<string, unknown>[] = [];
    let title = "Exclusive Cleaning Solutions Export";

    if (dataset === "customers") {
      title = recordId ? "Customer Record" : "Customers Export";
      columns = [
        { key: "full_name", header: "Customer Name", width: 26 },
        { key: "email", header: "Email", width: 30 },
        { key: "phone", header: "Phone", width: 18 },
        { key: "postcode", header: "Postcode", width: 14 },
        { key: "address_line", header: "Address", width: 32 },
        { key: "property_type", header: "Property Type", width: 18 },
        { key: "property_size", header: "Property Size", width: 20 },
        { key: "source", header: "Source", width: 16 },
        { key: "created_at", header: "Created At", width: 24 },
      ];
      if (recordId) {
        const r = await query(`SELECT * FROM public.customers WHERE id = $1`, [recordId]);
        rows = r.rows;
      } else if (idsParam.length > 0) {
        const r = await query(`SELECT * FROM public.customers WHERE id = ANY($1::uuid[]) ORDER BY created_at DESC`, [idsParam]);
        rows = r.rows;
      } else {
        const { whereClause, params, orderBy } = buildCustomerFilterQuery(req.query);
        const r = await query(`SELECT c.* FROM public.customers c ${whereClause} ORDER BY ${orderBy} LIMIT 5000`, params);
        rows = r.rows;
      }
    } else if (dataset === "quotes") {
      title = recordId ? "Quote Request Record" : "Quote Requests Export";
      columns = [
        { key: "reference_code", header: "Reference", width: 16 },
        { key: "customer_name", header: "Customer Name", width: 24 },
        { key: "customer_email", header: "Email", width: 28 },
        { key: "customer_phone", header: "Phone", width: 18 },
        { key: "service_type", header: "Service", width: 28 },
        { key: "postcode", header: "Postcode", width: 14 },
        { key: "preferred_date", header: "Preferred Date", width: 16 },
        { key: "frequency", header: "Frequency", width: 18 },
        { key: "quoted_amount_gbp", header: "Quoted (£)", width: 14 },
        { key: "status", header: "Status", width: 18 },
        { key: "assigned_admin_name", header: "Assigned To", width: 22 },
        { key: "created_at", header: "Received At", width: 24 },
      ];
      if (recordId) {
        const r = await query(
          `SELECT q.*, c.full_name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
                  a.full_name AS assigned_admin_name
           FROM public.quote_requests q
           INNER JOIN public.customers c ON c.id = q.customer_id
           LEFT JOIN public.administrators a ON a.id = q.assigned_admin_id
           WHERE q.id = $1`,
          [recordId]
        );
        rows = r.rows;
      } else if (idsParam.length > 0) {
        const r = await query(
          `SELECT q.*, c.full_name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
                  a.full_name AS assigned_admin_name
           FROM public.quote_requests q
           INNER JOIN public.customers c ON c.id = q.customer_id
           LEFT JOIN public.administrators a ON a.id = q.assigned_admin_id
           WHERE q.id = ANY($1::uuid[]) ORDER BY q.created_at DESC`,
          [idsParam]
        );
        rows = r.rows;
      } else {
        const { whereClause, params, orderBy } = buildQuoteFilterQuery(req.query);
        const r = await query(
          `SELECT q.*, c.full_name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
                  a.full_name AS assigned_admin_name
           FROM public.quote_requests q
           INNER JOIN public.customers c ON c.id = q.customer_id
           LEFT JOIN public.administrators a ON a.id = q.assigned_admin_id
           ${whereClause} ORDER BY ${orderBy} LIMIT 5000`,
          params
        );
        rows = r.rows;
      }
    } else if (dataset === "bookings") {
      title = recordId ? "Cleaning Booking Record" : "Cleaning Bookings Export";
      columns = [
        { key: "reference_code", header: "Booking Ref", width: 18 },
        { key: "quote_reference", header: "Original Quote Ref", width: 20 },
        { key: "customer_name", header: "Customer Name", width: 24 },
        { key: "customer_email", header: "Email", width: 28 },
        { key: "customer_phone", header: "Phone", width: 18 },
        { key: "service_type", header: "Service", width: 28 },
        { key: "postcode", header: "Postcode", width: 14 },
        { key: "scheduled_date", header: "Scheduled Date", width: 16 },
        { key: "start_time", header: "Start Time", width: 14 },
        { key: "end_time", header: "End Time", width: 14 },
        { key: "price_gbp", header: "Price (£)", width: 14 },
        { key: "status", header: "Booking Status", width: 18 },
        { key: "service_job_status", header: "Service Status", width: 18 },
        { key: "assigned_admin_name", header: "Assigned To", width: 22 },
      ];
      if (recordId) {
        const r = await query(
          `SELECT b.*, c.full_name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
                  a.full_name AS assigned_admin_name
           FROM public.bookings b
           INNER JOIN public.customers c ON c.id = b.customer_id
           LEFT JOIN public.administrators a ON a.id = b.assigned_admin_id
           WHERE b.id = $1`,
          [recordId]
        );
        rows = r.rows;
      } else if (idsParam.length > 0) {
        const r = await query(
          `SELECT b.*, c.full_name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
                  a.full_name AS assigned_admin_name
           FROM public.bookings b
           INNER JOIN public.customers c ON c.id = b.customer_id
           LEFT JOIN public.administrators a ON a.id = b.assigned_admin_id
           WHERE b.id = ANY($1::uuid[]) ORDER BY b.scheduled_date DESC`,
          [idsParam]
        );
        rows = r.rows;
      } else {
        const { whereClause, params, orderBy } = buildBookingFilterQuery(req.query);
        const r = await query(
          `SELECT b.*, c.full_name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
                  a.full_name AS assigned_admin_name
           FROM public.bookings b
           INNER JOIN public.customers c ON c.id = b.customer_id
           LEFT JOIN public.administrators a ON a.id = b.assigned_admin_id
           ${whereClause} ORDER BY ${orderBy} LIMIT 5000`,
          params
        );
        rows = r.rows;
      }
    } else if (dataset === "communications") {
      title = recordId ? "Conversation Record" : "Communications Export";
      columns = [
        { key: "reference_code", header: "Request Ref", width: 20 },
        { key: "customer_name", header: "Customer Name", width: 24 },
        { key: "customer_email", header: "Email", width: 28 },
        { key: "customer_phone", header: "Phone", width: 18 },
        { key: "channel", header: "Channel", width: 16 },
        { key: "subject", header: "Subject", width: 30 },
        { key: "status", header: "Status", width: 18 },
        { key: "last_message_preview", header: "Last Message", width: 40 },
        { key: "last_message_at", header: "Last Activity", width: 24 },
      ];
      const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
      const channel = typeof req.query.channel === "string" ? req.query.channel.trim() : "";
      const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
      const conds: string[] = [];
      const params: unknown[] = [];
      if (recordId) {
        params.push(recordId);
        conds.push(`conv.id = $${params.length}`);
      } else {
        if (search) {
          params.push(`%${search}%`);
          conds.push(`(c.full_name ILIKE $${params.length} OR c.email ILIKE $${params.length} OR conv.subject ILIKE $${params.length})`);
        }
        if (channel) {
          params.push(channel.split(","));
          conds.push(`conv.channel = ANY($${params.length}::text[])`);
        }
        if (status) {
          params.push(status.split(","));
          conds.push(`conv.status = ANY($${params.length}::text[])`);
        }
      }
      const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
      const r = await query(
        `SELECT conv.*, c.full_name AS customer_name, c.email AS customer_email, c.phone AS customer_phone
         FROM public.conversations conv INNER JOIN public.customers c ON c.id = conv.customer_id
         ${where} ORDER BY conv.last_message_at DESC LIMIT 5000`,
        params
      );
      rows = r.rows;
    } else {
      throw new AppError("Unsupported export dataset.", 400);
    }

    const scope = recordId ? "individual" : Object.keys(req.query).length > 1 ? "filtered" : "grouped";
    await logExportRecord({
      adminId: req.admin!.id,
      exportType: dataset,
      format,
      scope,
      filtersApplied: req.query as Record<string, unknown>,
      recordCount: rows.length,
    });

    await recordAuditLog({
      adminId: req.admin!.id,
      actorEmail: req.admin!.email,
      action: "data_exported",
      resourceType: dataset,
      resourceId: recordId || "bulk",
      details: { format, scope, recordCount: rows.length, filters: req.query },
      ipAddress: req.ip,
    });

    const filenameBase = `ecs-${dataset}-${new Date().toISOString().slice(0, 10)}`;

    if (format === "csv") {
      const buf = generateCsvBuffer(columns, rows);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${filenameBase}.csv"`);
      res.send(buf);
      return;
    }

    if (format === "xlsx") {
      const buf = await generateXlsxBuffer(dataset, columns, rows);
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${filenameBase}.xlsx"`);
      res.send(buf);
      return;
    }

    const pdfBuf = await generatePdfBuffer({
      title,
      subtitle: `Exported by ${req.admin!.fullName} • ${new Date().toLocaleDateString("en-GB")}`,
      columns,
      rows,
      isIndividual: Boolean(recordId),
    });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filenameBase}.pdf"`);
    res.send(pdfBuf);
  } catch (err) {
    next(err);
  }
}
