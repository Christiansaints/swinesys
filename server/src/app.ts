import express, { type ErrorRequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import cors from 'cors';
import helmet from 'helmet';
import { frontendOrigins } from './config/auth';
import { serveFrontend } from './config/frontend';
import prisma from './config/db';
import authRoutes from './routes/authRoutes';
import breedingStockRoutes from './routes/breedingStockRoutes';
import matingRoutes from './routes/matingRoutes';
import analyticsRoutes from './routes/analyticsRoutes';
import userRoutes from './routes/userRoutes';
import settingsRoutes from './routes/settingsRoutes';
import { createCrudRouter } from './routes/crudFactory';
import { financialInput, performanceInput } from './routes/recordInputs';
import healthRoutes from './routes/healthRoutes';
import farrowRoutes from './routes/farrowRoutes';
import weaningRoutes from './routes/weaningRoutes';
import feedingMonitorRoutes from './routes/feedingMonitorRoutes';
import salesRoutes from './routes/salesRoutes';
import surveyRoutes from './routes/surveyRoutes';
import pigletHistoryRoutes from './routes/pigletHistoryRoutes';
import { authenticateToken } from './middleware/authMiddleware';
import { trustedAuthProxies } from './middleware/authRateLimit';
import { authenticateOfflineSubmission, offlineEntryRoutes, reserveOfflineSubmission } from './middleware/offlineSubmission';

const app = express();
if (trustedAuthProxies.length) app.set('trust proxy', trustedAuthProxies);
else if (process.env.RENDER === 'true') app.set('trust proxy', 1);

// Middleware
app.use(helmet());
app.use(cors({
  origin: frontendOrigins,
  credentials: true,
  exposedHeaders: ['Retry-After'],
}));
app.use(express.json());

app.get('/healthz', async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    await prisma.$queryRaw`
      SELECT h."purpose", h."comments", h."batch_number", h."assessment_id", h."revision", b."number"
      FROM "HealthRecord" h CROSS JOIN "FarmBatch" b CROSS JOIN "BatchHealthPolicyRevision"
      LIMIT 0
    `;
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});

app.post(offlineEntryRoutes, authenticateOfflineSubmission, reserveOfflineSubmission);

app.get('/api/privacy-notice', (_req, res) => {
  res.set('Cache-Control', 'no-store').json({
    controller: process.env.PRIVACY_CONTROLLER_NAME?.trim() || null,
    contact: process.env.PRIVACY_CONTACT_EMAIL?.trim() || null,
    retention: process.env.PRIVACY_RETENTION_NOTICE?.trim() || null,
  });
});

// Routes that both staff and admin can access
app.use('/api/auth', authRoutes);
app.use('/api/breeding-stock', breedingStockRoutes);
app.use('/api/mating', matingRoutes);
app.use('/api/health', healthRoutes);
app.use('/api/schedules', authenticateToken, createCrudRouter('breedingSchedule', ['heat_cycle_date', 'planned_mating', 'pregnancy_check', 'expected_farrow', 'weaning_schedule']));
app.use('/api/sales', authenticateToken, salesRoutes);
app.use('/api/feeding', authenticateToken, createCrudRouter('feedingSchedule'));
app.use('/api/analytics', analyticsRoutes);
app.use('/api/feeding-monitor', feedingMonitorRoutes);
app.use('/api/users', authenticateToken, userRoutes);
app.use('/api/settings', authenticateToken, settingsRoutes);
app.use('/api/surveys', authenticateToken, surveyRoutes);
app.use('/api/farrow', authenticateToken, farrowRoutes);
app.use('/api/weaning', weaningRoutes);
app.use('/api/financials', authenticateToken, createCrudRouter('financialRecord', ['transaction_date'], [], {}, financialInput));
app.use('/api/performance', authenticateToken, createCrudRouter('performanceRecord', [], ['pig_id'], { pig: true }, performanceInput));
app.use('/api/piglet-history', authenticateToken, pigletHistoryRoutes);
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});
serveFrontend(app);

// Error Handling Middleware
const handleError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const status = error && typeof error === 'object' && 'status' in error ? error.status : undefined;
  const clientMessages: Record<number, string> = {
    400: 'The request could not be read. Check that it contains valid JSON.',
    413: 'The request is too large.',
    415: 'The request uses an unsupported format or encoding.',
  };
  if (typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 500) {
    res.status(status).json({ error: clientMessages[status] ?? 'The request could not be processed.' });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === 'P2021' || error.code === 'P2022' ||
        (error.code === 'P2010' && (error.meta?.code === '42P01' || error.meta?.code === '42703')))) {
    console.error('[Database schema]', error.code, _req.method, _req.path);
    res.status(503).json({ error: 'The database schema needs an update before this page can load.' });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
};
app.use(handleError);

export default app;
