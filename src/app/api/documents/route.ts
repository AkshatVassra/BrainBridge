import { body, handle } from '@/lib/auth';
import { addDocument, listDocuments } from '@/lib/services';

export const GET = handle((_req, user) => listDocuments(user));
export const POST = handle(async (req, user) => addDocument(user, await body(req)));
