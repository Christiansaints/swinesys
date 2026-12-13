import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../config/db';
import { jwtSecret } from '../config/auth';

export interface AuthRequest extends Request {
  user?: any;
}

export const authenticateToken = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  if (req.user) {
    next();
    return;
  }

  const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];

  if (!token) {
    res.status(401).json({ error: 'Access denied, token missing!' });
    return;
  }

  let claims: string | jwt.JwtPayload;
  try {
    claims = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
  } catch {
    res.status(401).json({ error: 'Token is invalid or expired' });
    return;
  }

  if (typeof claims === 'string' || typeof claims.sid !== 'string' || typeof claims.id !== 'string') {
    res.status(401).json({ error: 'Token is invalid or expired' });
    return;
  }

  const session = await prisma.refreshSession.findUnique({
    where: { id: claims.sid },
    include: { user: { select: { id: true, username: true, role: true, account_status: true } } },
  });
  if (!session || session.user_id !== claims.id || session.revoked_at ||
      session.expires_at <= new Date() || session.user.account_status !== 'ACTIVE') {
    res.status(401).json({ error: 'Session is invalid or expired' });
    return;
  }

  const { id, username, role } = session.user;
  req.user = { id, username, role };
  next();
};

export const requireAdmin = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (!req.user || !req.user.role || req.user.role.toUpperCase() !== 'ADMIN') {
    res.status(403).json({ error: 'Access denied, requires ADMIN role' });
    return;
  }
  next();
};
