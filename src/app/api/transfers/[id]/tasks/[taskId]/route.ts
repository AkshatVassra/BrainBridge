import { body, handle } from '@/lib/auth';
import { updateTransferTask } from '@/lib/services';

type Ctx = { params: Promise<{ id: string; taskId: string }> };
export const PATCH = handle<Ctx>(async (req, user, { params }) => {
  const { id, taskId } = await params;
  const { status, evidence } = await body<{ status: 'Pending' | 'In Progress' | 'Completed'; evidence?: string }>(req);
  return updateTransferTask(user, id, taskId, status, evidence);
});
