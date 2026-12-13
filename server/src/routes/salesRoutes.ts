import { Router, Request, Response } from 'express';
import type { SalesRecord } from '@prisma/client';
import prisma from '../config/db';
import { authenticateToken, requireAdmin } from '../middleware/authMiddleware';

const router = Router();

router.use(authenticateToken);

function saleIncome(record: SalesRecord) {
  return {
    category: record.category,
    description: `Sale to ${record.buyer_name}`,
    amount: record.total_amount,
    quantity: record.quantity,
    unit_price: record.price_per_kg,
    payment_method: record.payment_status,
    transaction_date: record.sale_date,
    notes: record.notes,
  };
}

router.get('/', async (req: Request, res: Response) => {
  try {
    const records = await prisma.salesRecord.findMany({ orderBy: { created_at: 'desc' } });
    res.json(records);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const record = await prisma.salesRecord.findUnique({ where: { id: req.params.id as string } });
    if (!record) {
      res.status(404).json({ error: 'Record not found' });
      return;
    }
    res.json(record);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const data = { ...req.body };
    if (data.sale_date) {
      data.sale_date = new Date(data.sale_date);
    }
    
    const record = await prisma.$transaction(async tx => {
      const sale = await tx.salesRecord.create({ data });
      await tx.financialRecord.create({
        data: { ...saleIncome(sale), transaction_type: 'Income', receipt_status: 'Issued', reference_id: sale.id },
      });
      return sale;
    });

    res.status(201).json(record);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const data = { ...req.body };
    if (data.sale_date) {
      data.sale_date = new Date(data.sale_date);
    }

    const record = await prisma.$transaction(async tx => {
      const sale = await tx.salesRecord.update({ where: { id: req.params.id as string }, data });
      await tx.financialRecord.upsert({
        where: { reference_id: sale.id },
        update: saleIncome(sale),
        create: { ...saleIncome(sale), transaction_type: 'Income', receipt_status: 'Issued', reference_id: sale.id },
      });
      return sale;
    });

    res.json(record);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.delete('/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    await prisma.$transaction(async tx => {
      await tx.salesRecord.delete({ where: { id } });
      await tx.financialRecord.deleteMany({ where: { reference_id: id } });
    });
    
    res.status(204).send();
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

export default router;
