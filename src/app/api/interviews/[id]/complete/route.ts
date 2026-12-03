import { handle } from '@/lib/auth';
import { completeInterview } from '@/lib/services';

type Ctx = { params: Promise<{ id: string }> };
export const POST = handle<Ctx>(async (_req, user, { params }) => completeInterview(user, (await params).id));
