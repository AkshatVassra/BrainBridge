import { handle } from '@/lib/auth';
import { sessionInfo } from '@/lib/services';

export const GET = handle((_req, user) => sessionInfo(user));
