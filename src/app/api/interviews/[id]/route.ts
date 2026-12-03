import { handle } from '@/lib/auth';
import { getInterview } from '@/lib/services';

type Ctx = { params: Promise<{ id: string }> };
export const GET = handle<Ctx>(async (_req, user, { params }) => getInterview(user, (await params).id));
