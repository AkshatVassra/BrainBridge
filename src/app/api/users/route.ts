import { body, handle } from '@/lib/auth';
import { addUser, listUsers } from '@/lib/services';

export const GET = handle((_req, user) => listUsers(user));
export const POST = handle(async (req, user) => addUser(user, await body(req)));
