import { body, handle } from '@/lib/auth';
import { removeUser, setUserRole } from '@/lib/services';
import type { Role } from '@/lib/store';

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = handle<Ctx>(async (req, user, { params }) => {
  const { id } = await params;
  const { role } = await body<{ role: Role }>(req);
  return setUserRole(user, id, role);
});
export const DELETE = handle<Ctx>(async (_req, user, { params }) => removeUser(user, (await params).id));
