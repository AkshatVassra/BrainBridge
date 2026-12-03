import { handle, requireRole } from '@/lib/auth';
import { resetStore } from '@/lib/store';

export const POST = handle((_req, user) => {
  requireRole(user, ['Admin'], 'reset the demo data');
  resetStore();
  return { ok: true };
});
