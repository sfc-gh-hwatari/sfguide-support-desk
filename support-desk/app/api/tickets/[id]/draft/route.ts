import { badRequest, errorResponse } from '@/lib/api-error';
import { draftAnswer } from '@/lib/desk';
import { isTicketId, notFound } from '@/lib/validate';

export const dynamic = 'force-dynamic';

/** POST /api/tickets/:id/draft: AI_COMPLETE writes a reply draft grounded in the Cortex Search hits. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isTicketId(id)) return badRequest('問い合わせ番号の形式が正しくありません。');
  try {
    const draft = await draftAnswer(id);
    return draft ? Response.json(draft) : notFound('この問い合わせは見つかりませんでした。');
  } catch (e) {
    return errorResponse('draft', e);
  }
}
