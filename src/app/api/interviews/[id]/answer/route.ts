import { body, handle } from '@/lib/auth';
import { answerInterview } from '@/lib/services';

type Ctx = { params: Promise<{ id: string }> };
export const POST = handle<Ctx>(async (req, user, { params }) => {
  const { answer } = await body<{ answer: string }>(req);
  return answerInterview(user, (await params).id, answer);
});
