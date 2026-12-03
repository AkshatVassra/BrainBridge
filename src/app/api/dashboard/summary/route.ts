import { handle } from '@/lib/auth';
import { dashboard } from '@/lib/services';

export const GET = handle((_req, user) => dashboard(user));
