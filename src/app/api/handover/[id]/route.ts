import { handle } from '@/lib/auth';
import { buildHandover } from '@/lib/handover';

type Ctx = { params: Promise<{ id: string }> };
export const GET = handle<Ctx>(async (_req, user, { params }) => buildHandover(user, (await params).id));
