import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import authRoutes from './routes/authRoutes';
import breedingStockRoutes from './routes/breedingStockRoutes';
import matingRoutes from './routes/matingRoutes';
import analyticsRoutes from './routes/analyticsRoutes';
import userRoutes from './routes/userRoutes';
import { createCrudRouter } from './routes/crudFactory';

dotenv.config();

const app = express();

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/breeding-stock', breedingStockRoutes);
app.use('/api/mating', matingRoutes);
app.use('/api/farrow', createCrudRouter('farrowRecord', ['farrow_date']));
app.use('/api/weaning', createCrudRouter('weaningRecord', ['weaning_date']));
app.use('/api/health', createCrudRouter('healthRecord', ['treatment_date']));
app.use('/api/schedules', createCrudRouter('breedingSchedule', ['heat_cycle_date', 'planned_mating', 'pregnancy_check', 'expected_farrow', 'weaning_schedule']));
app.use('/api/sales', createCrudRouter('salesRecord', ['sale_date']));
app.use('/api/feeding', createCrudRouter('feedingSchedule'));
app.use('/api/performance', createCrudRouter('performanceRecord'));
app.use('/api/financials', createCrudRouter('financialRecord', ['transaction_date']));
app.use('/api/analytics', analyticsRoutes);
app.use('/api/users', userRoutes);

// Error Handling Middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal Server Error', message: err.message });
});

export default app;
