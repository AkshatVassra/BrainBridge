import { handle, requireRole } from '@/lib/auth';
import { DEMO_ORG_IDS, resetStore } from '@/lib/store';
import { HttpError } from '@/lib/auth';

export const POST = handle((_req, user) => {
  requireRole(user, ['Admin'], 'reset the demo data');
  if (!DEMO_ORG_IDS.includes(user.orgId)) throw new HttpError(403, 'Only the demo organizations can be reset.');
  resetStore();
  return { ok: true };
});
