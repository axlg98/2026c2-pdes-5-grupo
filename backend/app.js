import cors from 'cors';
import express from 'express';
import pool, { db } from './db/connection.js';
import createHotelRouter from './routes/hotelRoutes.js';
import createAgenciaRouter from './routes/agenciaRoutes.js';
import createAuthRouter from './routes/authRoutes.js';
import createFavoritoRouter from './routes/favoritoRoutes.js';
import createPaqueteRouter from './routes/paqueteRoutes.js';
import createCompraRouter from './routes/compraRoutes.js';
import createAdminReportRouter from './routes/adminReportRoutes.js';
import {auth} from './middlewares/auth.js'
import { requireRol } from './middlewares/requireRol.js'
import { ROLES } from './constants/roles.js';
import swaggerUI from 'swagger-ui-express';
import specs from './docs/swagger.js';
import { createHttpMetrics } from './observability/httpMetrics.js';
import { renderTopFiveReportMetrics } from './observability/reportMetrics.js';


export const createApp = ({
  database = db,
  healthCheck = () => pool.query('SELECT 1'),
  flightApiClient,
  corsOrigins = process.env.CORS_ORIGINS
    ?? (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173')
} = {}) => {
  const app = express();
  const metrics = createHttpMetrics();
  const allowedOrigins = new Set(corsOrigins.split(',').map((origin) => origin.trim()).filter(Boolean));

  app.disable('x-powered-by');
  app.use(metrics.middleware);
  app.use(cors({
    origin: (origin, callback) => callback(null, Boolean(origin && allowedOrigins.has(origin)))
  }));
  app.use('/api-docs', swaggerUI.serve, swaggerUI.setup(specs));
  app.use(express.json());

  app.get('/metrics', async (_req, res) => {
    try {
      const reportMetrics = await renderTopFiveReportMetrics(database);
      res.type('text/plain; version=0.0.4; charset=utf-8')
        .send(`${metrics.render()}${reportMetrics}`);
    } catch (error) {
      console.error('Error loading report metrics:', error);
      res.status(500).type('text/plain').send('Unable to collect report metrics.');
    }
  });

  app.get('/health', async (req, res) => {
    try {
      await healthCheck();
      res.status(200).json({ status: 'ok' });
    } catch (error) {
      console.error('Database connection error:', error);
      res.status(500).json({ status: 'error' });
    }
  });

  app.use('/api/hoteles', createHotelRouter(database));
  app.use('/api/paquetes', createPaqueteRouter(database));
  app.use('/api/compras', createCompraRouter(
    database,
    flightApiClient ? { flightApiClient } : {}
  ));
  app.use('/api/admin/reportes', createAdminReportRouter(database));
  app.use('/api/agencia', createAgenciaRouter(
    database,
    flightApiClient ? { flightApiClient } : {}
  ));
  app.use('/api/auth', createAuthRouter(database));
  app.use('/api/favoritos', auth, requireRol(ROLES.COMPRADOR, ROLES.ADMIN), createFavoritoRouter(database))

  return app;
};
