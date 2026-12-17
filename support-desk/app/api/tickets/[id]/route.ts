import { badRequest, errorResponse } from '@/lib/api-error';
import { getTicket } from '@/lib/desk';
import { isTicketId, notFound } from '@/lib/validate';

export const dynamic = 'force-dynamic';

/** GET /api/tickets/:id: the ticket, its (masked) thread and the customer's history. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isTicketId(id)) return badRequest('問い合わせ番号の形式が正しくありません。');
  try {
    const detail = await getTicket(id);
    return detail ? Response.json(detail) : notFound('この問い合わせは見つかりませんでした。');
  } catch (e) {
    return errorResponse('ticket', e);
  }
}
