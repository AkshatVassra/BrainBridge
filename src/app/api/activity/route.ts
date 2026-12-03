import { handle } from '@/lib/auth';
import { activity } from '@/lib/services';

export const GET = handle((_req, user) => activity(user));
