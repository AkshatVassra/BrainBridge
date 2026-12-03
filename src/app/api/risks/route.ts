import { handle } from '@/lib/auth';
import { computeRisks } from '@/lib/services';

export const GET = handle((_req, user) => computeRisks(user));
