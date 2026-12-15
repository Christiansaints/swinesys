import { createHash } from 'node:crypto';
import type { RequestHandler } from 'express';
import prisma from '../config/db';
import { authenticateToken, type AuthRequest } from './authMiddleware';

export const offlineEntryRoutes = [
  '/breeding-stock', '/mating', '/farrow', '/weaning', '/health',
  '/feeding', '/feeding-monitor/inventory', '/sales', '/financials',
  '/performance', '/piglet-history', '/surveys',
].map(path => `/api${path}`);

export const authenticateOfflineSubmission: RequestHandler = (req, res, next) => {
  if (!req.get('Idempotency-Key')) {
    next();
    return;
  }
  return authenticateToken(req, res, next);
};

export const reserveOfflineSubmission: RequestHandler = async (req: AuthRequest, res, next) => {
  const id = req.get('Idempotency-Key');
  if (!id) {
    next();
    return;
  }
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id)) {
    res.status(400).json({ error: 'Invalid offline submission ID.' });
    return;
  }
  const userId: string = req.user.id;
  const fingerprintBody = req.method === 'POST'
    ? [req.path, req.body]
    : [req.method, req.originalUrl, req.get('If-Match'), req.body];
  const fingerprint = createHash('sha256').update(JSON.stringify(fingerprintBody)).digest('hex');
  const created = await prisma.offlineSubmission.createMany({
    data: { id, user_id: userId, fingerprint },
    skipDuplicates: true,
  });
  if (!created.count) {
    const receipt = await prisma.offlineSubmission.findUnique({ where: { id } });
    if (receipt?.user_id === userId && receipt.fingerprint === fingerprint &&
      receipt.status_code !== null && receipt.status_code >= 200 && receipt.status_code < 300) {
      res.status(204).end();
    } else {
      res.status(409).json({ error: 'Check whether this offline entry was saved before submitting it again.' });
    }
    return;
  }
  res.once('finish', () => {
    void prisma.offlineSubmission.update({ where: { id }, data: { status_code: res.statusCode } })
      .catch(() => console.error('Could not update an offline submission receipt.'));
  });
  next();
};
