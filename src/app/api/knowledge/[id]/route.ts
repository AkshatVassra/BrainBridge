import { body, handle } from '@/lib/auth';
import { getKnowledge, reviewKnowledge } from '@/lib/services';

type Ctx = { params: Promise<{ id: string }> };
export const GET = handle<Ctx>(async (_req, user, { params }) => getKnowledge(user, (await params).id));
export const PATCH = handle<Ctx>(async (req, user, { params }) =>
  reviewKnowledge(user, (await params).id, await body(req))
);
