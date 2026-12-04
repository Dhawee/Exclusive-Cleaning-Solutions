import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { query } from "../config/database";

export type ExportFormat = "csv" | "xlsx" | "pdf";

export interface ExportColumn {
  key: string;
  header: string;
  width?: number;
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function logExportRecord(params: {
  adminId: string;
  exportType: string;
  format: ExportFormat;
  scope: "individual" | "grouped" | "filtered";
  filtersApplied: Record<string, unknown>;
  recordCount: number;
}): Promise<void> {
  await query(
    `INSERT INTO public.export_records (admin_id, export_type, format, scope, filters_applied, record_count)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
    [
      params.adminId,
      params.exportType,
      params.format,
      params.scope,
      JSON.stringify(params.filtersApplied),
      params.recordCount,
    ]
  );
}

export function generateCsvBuffer(columns: ExportColumn[], rows: Record<string, unknown>[]): Buffer {
  const headerLine = columns.map((c) => escapeCsvCell(c.header)).join(",");
  const dataLines = rows.map((row) =>
    columns.map((c) => escapeCsvCell(row[c.key])).join(",")
  );
  // Prepend UTF-8 BOM for clean Excel opening
  return Buffer.from("\uFEFF" + [headerLine, ...dataLines].join("\r\n"), "utf8");
}

export async function generateXlsxBuffer(
  sheetName: string,
  columns: ExportColumn[],
  rows: Record<string, unknown>[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Exclusive Cleaning Solutions";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetName.slice(0, 31));
  sheet.columns = columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width || 22,
  }));

  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF102B4E" },
  };

  for (const row of rows) {
    const cleanRow: Record<string, unknown> = {};
    for (const col of columns) {
      const val = row[col.key];
      cleanRow[col.key] = val instanceof Date ? val.toISOString() : val ?? "";
    }
    sheet.addRow(cleanRow);
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function generatePdfBuffer(params: {
  title: string;
  subtitle: string;
  columns: ExportColumn[];
  rows: Record<string, unknown>[];
  isIndividual?: boolean;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // Header band
    doc.rect(0, 0, doc.page.width, 75).fill("#102B4E");
    doc.fillColor("#28ABE3").fontSize(9).text("EXCLUSIVE CLEANING SOLUTIONS — BRISTOL", 40, 20);
    doc.fillColor("#FFFFFF").fontSize(16).text(params.title, 40, 34);
    doc.fillColor("#CBD5E1").fontSize(9).text(params.subtitle, 40, 56);

    doc.moveDown(3);
    doc.fillColor("#171717");

    if (params.isIndividual && params.rows.length === 1) {
      const record = params.rows[0];
      let y = 98;
      for (const col of params.columns) {
        if (y > 760) {
          doc.addPage();
          y = 50;
        }
        doc.font("Helvetica-Bold").fontSize(9).fillColor("#475569").text(col.header, 40, y, { width: 160 });
        doc.font("Helvetica").fontSize(10).fillColor("#0F172A").text(String(record[col.key] ?? "—"), 210, y, { width: 340 });
        y += Math.max(20, doc.heightOfString(String(record[col.key] ?? "—"), { width: 340 }) + 8);
      }
    } else {
      let y = 98;
      doc.fontSize(8).fillColor("#64748B").text(`Generated: ${new Date().toUTCString()} • Total Records: ${params.rows.length}`, 40, y);
      y += 22;

      params.rows.forEach((row, index) => {
        if (y > 730) {
          doc.addPage();
          y = 50;
        }
        doc.font("Helvetica-Bold").fontSize(9).fillColor("#102B4E").text(`Record #${index + 1}`, 40, y);
        y += 14;
        for (const col of params.columns) {
          if (y > 760) {
            doc.addPage();
            y = 50;
          }
          const val = String(row[col.key] ?? "—");
          doc.font("Helvetica-Bold").fontSize(8).fillColor("#475569").text(`${col.header}:`, 48, y, { continued: true });
          doc.font("Helvetica").fontSize(8).fillColor("#0F172A").text(` ${val}`, { width: 490 });
          y += 12;
        }
        y += 8;
        doc.moveTo(40, y).lineTo(555, y).strokeColor("#E2E8F0").stroke();
        y += 10;
      });
    }

    doc.end();
  });
}
