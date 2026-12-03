import { body, handle } from '@/lib/auth';
import { deleteDocument, getDocument, updateDocumentLinks } from '@/lib/services';

type Ctx = { params: Promise<{ id: string }> };
export const GET = handle<Ctx>(async (_req, user, { params }) => getDocument(user, (await params).id));
export const PATCH = handle<Ctx>(async (req, user, { params }) => updateDocumentLinks(user, (await params).id, await body(req)));
export const DELETE = handle<Ctx>(async (_req, user, { params }) => deleteDocument(user, (await params).id));
