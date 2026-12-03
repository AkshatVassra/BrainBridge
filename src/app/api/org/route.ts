import { body, handle } from '@/lib/auth';
import { getOrg, updateOrg } from '@/lib/services';

export const GET = handle((_req, user) => getOrg(user));
export const PATCH = handle(async (req, user) => updateOrg(user, await body(req)));
