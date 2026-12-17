import { badRequest, errorResponse } from '@/lib/api-error';
import { getTicketKnowledge } from '@/lib/desk';
import { isTicketId, notFound } from '@/lib/validate';

export const dynamic = 'force-dynamic';

/** GET /api/tickets/:id/knowledge: Cortex Search hits for the ticket's AI summary. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isTicketId(id)) return badRequest('問い合わせ番号の形式が正しくありません。');
  try {
    const hits = await getTicketKnowledge(id);
    return hits ? Response.json(hits) : notFound('この問い合わせは見つかりませんでした。');
  } catch (e) {
    return errorResponse('ticket-knowledge', e);
  }
}
