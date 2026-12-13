import 'dotenv/config';
import { randomBytes } from 'node:crypto';

export const isProduction = process.env.NODE_ENV === 'production';
const configuredSecret = process.env.JWT_SECRET;

if (isProduction && (!configuredSecret || Buffer.byteLength(configuredSecret) < 32)) {
  throw new Error('Set JWT_SECRET to a random secret of at least 32 bytes in production');
}

export const jwtSecret = configuredSecret || randomBytes(32);
const localOrigins = 'http://localhost:5173,http://localhost:4173,http://127.0.0.1:5173,http://127.0.0.1:4173';
export const frontendOrigins = [process.env.FRONTEND_ORIGINS ?? (isProduction ? '' : localOrigins), process.env.RENDER_EXTERNAL_URL ?? '']
  .join(',')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);
