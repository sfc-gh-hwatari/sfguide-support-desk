import { badRequest, errorResponse } from '@/lib/api-error';
import { draftFaq } from '@/lib/desk';
import { isTopicId, notFound } from '@/lib/validate';

export const dynamic = 'force-dynamic';

/** POST /api/gaps/:id/draft: AI_COMPLETE drafts a FAQ article (or a revision of the nearest one). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isTopicId(id)) return badRequest('話題の番号が正しくありません。');
  try {
    const draft = await draftFaq(id);
    return draft ? Response.json(draft) : notFound('この話題は見つかりませんでした。');
  } catch (e) {
    return errorResponse('faq-draft', e);
  }
}
