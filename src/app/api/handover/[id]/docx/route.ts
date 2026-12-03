import { handle } from '@/lib/auth';
import { buildHandover, handoverDocx } from '@/lib/handover';

type Ctx = { params: Promise<{ id: string }> };
export const GET = handle<Ctx>(async (_req, user, { params }) => {
  const h = buildHandover(user, (await params).id);
  const file = handoverDocx(h);
  const name = `Handover - ${h.title}`.replace(/[^\w\- ]+/g, '').slice(0, 80);
  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': `attachment; filename="${name}.docx"`,
    },
  });
});
