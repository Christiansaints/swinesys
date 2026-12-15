import prisma from '../config/db';
import { environmentHealthPolicy, healthPolicySchema, type HealthPolicy } from '../config/batchHealth';

export async function currentBatchHealthPolicy() {
  const saved = await prisma.batchHealthPolicyRevision.findFirst({ orderBy: { id: 'desc' } });
  if (saved) {
    const policy = healthPolicySchema.safeParse(saved.policy);
    if (policy.success) return { source: 'settings' as const, policy: policy.data, versionId: saved.id, updatedAt: saved.created_at };
    return null;
  }
  return environmentHealthPolicy
    ? { source: 'environment' as const, policy: environmentHealthPolicy, versionId: null, updatedAt: null }
    : null;
}

export function appendBatchHealthPolicy(policy: HealthPolicy, actor: { id: string; username: string }) {
  return prisma.batchHealthPolicyRevision.create({
    data: { policy, created_by_id: actor.id, created_by_username: actor.username },
  });
}
