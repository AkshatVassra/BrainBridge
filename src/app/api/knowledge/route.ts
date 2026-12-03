import { handle } from '@/lib/auth';
import { listKnowledge } from '@/lib/services';

export const GET = handle((req, user) => {
  const sp = new URL(req.url).searchParams;
  return listKnowledge(user, sp.get('query') || undefined, sp.get('status') || undefined);
});
