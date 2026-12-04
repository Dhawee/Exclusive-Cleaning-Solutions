import cors from "cors";
import express, { Request, Response } from "express";
import helmet from "helmet";
import { checkDatabaseHealth } from "./config/database";
import { env, getAllowedOrigins } from "./config/env";
import { errorHandler } from "./middleware/errorHandler";
import adminRoutes from "./routes/adminRoutes";
import authRoutes from "./routes/authRoutes";
import publicRoutes from "./routes/publicRoutes";
import webhookRoutes from "./routes/webhookRoutes";

export function createApp() {
  const app = express();
  app.set("trust proxy", 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  const allowedOrigins = getAllowedOrigins();
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/+$/, "");
        if (allowedOrigins.includes(normalized)) {
          callback(null, true);
          return;
        }
        if (env.CORS_ALLOW_VERCEL_PREVIEWS && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalized)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );

  // Capture rawBody for webhook HMAC signature verification
  app.use(
    express.json({
      limit: "2mb",
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));

  // Healthcheck
  app.get("/health", async (_req: Request, res: Response) => {
    const db = await checkDatabaseHealth();
    res.status(db.ok ? 200 : 503).json({
      status: db.ok ? "ok" : "degraded",
      service: "exclusive-cleaning-backend",
      database: db,
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/public", publicRoutes);
  app.use("/api/admin/auth", authRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/webhooks", webhookRoutes);

  app.use((_req, res) => {
    res.status(404).json({ success: false, message: "Endpoint not found." });
  });

  app.use(errorHandler);
  return app;
}
