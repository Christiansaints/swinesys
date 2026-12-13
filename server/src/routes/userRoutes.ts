import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../config/db';
import { authenticateToken, AuthRequest } from '../middleware/authMiddleware';

const router = Router();

// All routes require authentication
router.use(authenticateToken);

// Admin-only middleware
const adminOnly = (req: AuthRequest, res: Response, next: any) => {
  if (req.user?.role !== 'ADMIN') {
    res.status(403).json({ error: 'Admin access required' });
    return;
  }
  next();
};

// GET /api/users — list all staff (admin only)
router.get('/', adminOnly, async (req: AuthRequest, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        full_name: true,
        email: true,
        username: true,
        role: true,
        phone_number: true,
        address: true,
        account_status: true,
        created_at: true,
      },
      orderBy: { created_at: 'desc' }
    });
    res.json(users);
  } catch (error: any) {
    console.error('[GET /users]', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/users — create new staff (admin only)
router.post('/', adminOnly, async (req: AuthRequest, res: Response): Promise<void> => {
  const { full_name, email, username, password, role, phone_number, address } = req.body;

  if (!full_name || !email || !username || !password) {
    res.status(400).json({ error: 'full_name, email, username and password are required' });
    return;
  }

  try {
    const existing = await prisma.user.findFirst({
      where: { OR: [{ username }, { email }] }
    });
    if (existing) {
      res.status(409).json({ error: 'Username or email already exists' });
      return;
    }

    const password_hash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        full_name,
        email,
        username,
        password_hash,
        role: role || 'STAFF',
        phone_number: phone_number || null,
        address: address || null,
        account_status: 'ACTIVE',
      },
      select: {
        id: true, full_name: true, email: true, username: true,
        role: true, phone_number: true, account_status: true, created_at: true,
      }
    });
    res.status(201).json(user);
  } catch (error: any) {
    console.error('[POST /users]', error);
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/users/:id — update staff (admin only)
router.put('/:id', adminOnly, async (req: AuthRequest, res: Response): Promise<void> => {
  const { full_name, email, username, role, phone_number, address, account_status, password } = req.body;

  try {
    // Prevent admin from demoting themselves
    if (req.user?.id === req.params.id as string && role && role !== 'ADMIN') {
      res.status(400).json({ error: 'Cannot change your own role' });
      return;
    }

    const updateData: any = {};
    if (full_name) updateData.full_name = full_name;
    if (email) updateData.email = email;
    if (username) updateData.username = username;
    if (role) updateData.role = role;
    if (phone_number !== undefined) updateData.phone_number = phone_number;
    if (address !== undefined) updateData.address = address;
    if (account_status) updateData.account_status = account_status;
    if (password) updateData.password_hash = await bcrypt.hash(password, 10);

    const user = await prisma.user.update({
      where: { id: req.params.id as string },
      data: updateData,
      select: {
        id: true, full_name: true, email: true, username: true,
        role: true, phone_number: true, account_status: true, created_at: true,
      }
    });
    res.json(user);
  } catch (error: any) {
    console.error('[PUT /users/:id]', error);
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/users/:id — remove staff (admin only, cannot delete self)
router.delete('/:id', adminOnly, async (req: AuthRequest, res: Response): Promise<void> => {
  if (req.user?.id === req.params.id as string) {
    res.status(400).json({ error: 'Cannot delete your own account' });
    return;
  }
  try {
    await prisma.user.delete({ where: { id: req.params.id as string } });
    res.status(204).send();
  } catch (error: any) {
    console.error('[DELETE /users/:id]', error);
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/users/:id/toggle-status — activate/deactivate (admin only)
router.patch('/:id/toggle-status', adminOnly, async (req: AuthRequest, res: Response): Promise<void> => {
  if (req.user?.id === req.params.id as string) {
    res.status(400).json({ error: 'Cannot deactivate your own account' });
    return;
  }
  try {
    const user = await prisma.user.findUnique({ where: { id: req.params.id as string } });
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    const updated = await prisma.user.update({
      where: { id: req.params.id as string },
      data: { account_status: user.account_status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' },
      select: { id: true, full_name: true, account_status: true }
    });
    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
