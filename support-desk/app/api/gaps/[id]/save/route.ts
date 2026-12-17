import { badRequest, errorResponse, readJson } from '@/lib/api-error';
import { saveFaq } from '@/lib/desk';
import { isArticleId, isTopicId } from '@/lib/validate';

export const dynamic = 'force-dynamic';

/** POST /api/gaps/:id/save { title, body, basedOn? }: INSERT into KB.ARTICLE_DRAFTS (bind variables). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isTopicId(id)) return badRequest('話題の番号が正しくありません。');
  const b = await readJson(req);
  const title = typeof b?.title === 'string' ? b.title.trim().slice(0, 120) : '';
  const body = typeof b?.body === 'string' ? b.body.trim().slice(0, 6000) : '';
  if (!title || !body) return badRequest('見出しと本文を入力してください。');
  const basedOn = isArticleId(b?.basedOn) ? b.basedOn : null;
  try {
    return Response.json(await saveFaq(id, title, body, basedOn));
  } catch (e) {
    return errorResponse('faq-save', e);
  }
}
