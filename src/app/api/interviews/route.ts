import { body, handle } from '@/lib/auth';
import { createInterview, listInterviews } from '@/lib/services';

export const GET = handle((_req, user) => listInterviews(user));
export const POST = handle(async (req, user) => createInterview(user, await body(req)));
