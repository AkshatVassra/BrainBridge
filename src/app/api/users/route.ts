import { handle } from '@/lib/auth';
import { listUsers } from '@/lib/services';

export const GET = handle((_req, user) => listUsers(user));
