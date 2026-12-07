import { NextFunction, Request, Response } from "express";

export class AppError extends Error {
  statusCode: number;
  code?: string;

  constructor(message: string, statusCode = 400, code?: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
    });
    return;
  }

  const message = err instanceof Error ? err.message : "Internal server error";

  // Map Postgres custom availability errors from create_booking_atomic
  if (message.includes("BOOKING_UNAVAILABLE:") || message.includes("BOOKING_SLOT_FULL:") || message.includes("BOOKING_DAY_FULL:")) {
    res.status(409).json({
      success: false,
      code: message.split(":")[0],
      message: message.replace(/^BOOKING_[A-Z_]+:\s*/, ""),
    });
    return;
  }

  console.error("[Backend Error]", err);
  res.status(500).json({
    success: false,
    message: "An unexpected server error occurred.",
  });
}
