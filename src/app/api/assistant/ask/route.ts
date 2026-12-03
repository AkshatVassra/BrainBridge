import { body, handle } from '@/lib/auth';
import { ask } from '@/lib/services';

export const POST = handle(async (req, user) => {
  const { question } = await body<{ question: string }>(req);
  const result = ask(user, question);
  return Response.json(result);
});
