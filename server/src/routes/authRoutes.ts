import { Router, Request, Response, type CookieOptions } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../config/db';
import { authenticateToken, AuthRequest } from '../middleware/authMiddleware';
import { frontendOrigins, isProduction } from '../config/auth';
import { createRefreshSession, findCurrentRefreshSessionId, revokeRefreshSession, rotateRefreshToken } from '../services/refreshSessions';
import { limitAuth, limitLoginFailures, refundSuccessfulLogin } from '../middleware/authRateLimit';

const router = Router();
const refreshCookie = isProduction ? '__Host-swinesys-refresh' : 'swinesys-refresh';
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'strict',
  path: isProduction ? '/' : '/api/auth',
};

function readRefreshCookie(req: Request) {
  const prefix = `${refreshCookie}=`;
  const value = req.headers.cookie?.split(';').map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith(prefix))?.slice(prefix.length);
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : undefined;
}

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.method === 'POST' && req.headers.origin && !frontendOrigins.includes(req.headers.origin)) {
    res.status(403).json({ error: 'Origin is not allowed' });
    return;
  }
  next();
});

router.post('/login', limitAuth('loginNetwork'), limitLoginFailures, async (req: Request, res: Response): Promise<void> => {
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || !username.trim() || username.length > 256 ||
      typeof password !== 'string' || !password) {
    res.status(400).json({ error: 'Enter a valid username and password.' });
    return;
  }

  try {
    const user = await prisma.user.findUnique({ where: { username } });

    if (!user) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    if (user.account_status !== 'ACTIVE') {
      res.status(403).json({ error: 'Account is disabled' });
      return;
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const session = await createRefreshSession(user, readRefreshCookie(req));
    if (!session) {
      res.status(401).json({ error: 'Credentials changed. Please sign in again.' });
      return;
    }
    const { token, sessionId, secret, expiresAt } = session;
    await refundSuccessfulLogin(res);
    res.cookie(refreshCookie, secret, { ...cookieOptions, expires: expiresAt });

    res.json({
      message: 'Login successful',
      token,
      sessionId,
      user: {
        id: user.id,
        full_name: user.full_name,
        role: user.role,
        email: user.email
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/refresh', limitAuth('refreshNetwork'), limitAuth('refreshSession', async req => {
  const secret = readRefreshCookie(req);
  return secret ? findCurrentRefreshSessionId(secret) : undefined;
}), async (req, res): Promise<void> => {
  const secret = readRefreshCookie(req);
  const rotated = secret && await rotateRefreshToken(secret);
  if (!rotated) {
    res.clearCookie(refreshCookie, cookieOptions);
    res.status(401).json({ error: 'Session is invalid or expired' });
    return;
  }

  res.cookie(refreshCookie, rotated.secret, { ...cookieOptions, expires: rotated.expiresAt });
  res.json({ token: rotated.token, sessionId: rotated.sessionId });
});

router.post('/logout', limitAuth('logout'), async (req, res) => {
  const secret = readRefreshCookie(req);
  const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : undefined;
  if (!secret || await revokeRefreshSession(secret, sessionId)) {
    res.clearCookie(refreshCookie, cookieOptions);
  }
  res.json({ message: 'Logout successful' });
});

router.post('/password', limitAuth('password'), authenticateToken, async (req: AuthRequest, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof currentPassword !== 'string' || !currentPassword ||
      typeof newPassword !== 'string' || newPassword.length < 6 || Buffer.byteLength(newPassword) > 72) {
    res.status(400).json({ error: 'Enter your current password and a new password of at least 6 characters and at most 72 bytes.' });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { id: true, password_hash: true },
  });
  if (!user || !await bcrypt.compare(currentPassword, user.password_hash)) {
    res.status(400).json({ error: 'The current password is incorrect.' });
    return;
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  const changed = await prisma.$transaction(async tx => {
    const result = await tx.user.updateMany({
      where: { id: user.id, password_hash: user.password_hash, account_status: 'ACTIVE' },
      data: { password_hash: passwordHash },
    });
    if (!result.count) return false;
    await tx.refreshSession.updateMany({
      where: { user_id: user.id, revoked_at: null },
      data: { revoked_at: new Date() },
    });
    return true;
  });
  if (!changed) {
    res.status(409).json({ error: 'The account changed while saving. Sign in again and retry.' });
    return;
  }
  res.clearCookie(refreshCookie, cookieOptions).status(204).send();
});

router.get('/me', limitAuth('profile'), authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { id: true, full_name: true, email: true, username: true, role: true, profile_image: true }
    });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    res.json(user);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Utility to create first admin (use carefully in prod, maybe secure it)
if (!isProduction) router.post('/setup', limitAuth('setup'), async (req: Request, res: Response): Promise<void> => {
  try {
    const count = await prisma.user.count();
    if (count > 0) {
      res.status(400).json({ error: 'Setup already completed' });
      return;
    }

    const hashedPassword = await bcrypt.hash('admin123', 10);
    const admin = await prisma.user.create({
      data: {
        full_name: 'System Administrator',
        email: 'admin@swinesys.com',
        username: 'admin',
        password_hash: hashedPassword,
        role: 'ADMIN',
      }
    });

    res.json({ message: 'Admin created', user: admin });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;
