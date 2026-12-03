import { body, handle } from '@/lib/auth';
import { verifyTransfer } from '@/lib/services';

type Ctx = { params: Promise<{ id: string }> };
export const POST = handle<Ctx>(async (req, user, { params }) => {
  const { note } = await body<{ note: string }>(req);
  return verifyTransfer(user, (await params).id, note);
});
