import { body, handle } from '@/lib/auth';
import { createTransfer, listTransfers } from '@/lib/services';

export const GET = handle((_req, user) => listTransfers(user));
export const POST = handle(async (req, user) => createTransfer(user, await body(req)));
