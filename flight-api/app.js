import cors from "cors";
import express from "express";
import { createRoutes } from "./routes.js";
import { createHttpMetrics } from "./observability/httpMetrics.js";

export const createApp = ({
  database,
  corsOrigins = process.env.CORS_ORIGINS
    ?? (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173')
} = {}) => {
  const app = express();
  const metrics = createHttpMetrics();
  const allowedOrigins = new Set(corsOrigins.split(',').map((origin) => origin.trim()).filter(Boolean));
  app.disable("x-powered-by");
  app.use(metrics.middleware);
  app.use(cors({
    origin: (origin, callback) => callback(null, Boolean(origin && allowedOrigins.has(origin)))
  }));
  app.use(express.json());
  app.get("/metrics", (_req, res) => {
    res.type("text/plain; version=0.0.4; charset=utf-8").send(metrics.render());
  });
  app.use(createRoutes(database));
  app.use((error, _req, res, _next) => {
    console.error("Unhandled Flight API error:", error);
    res.status(500).json({ error: "Error interno de la API de vuelos." });
  });
  return app;
};
