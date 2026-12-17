import { badRequest, errorResponse } from '@/lib/api-error';
import { getArticle } from '@/lib/desk';
import { isArticleId, notFound } from '@/lib/validate';

export const dynamic = 'force-dynamic';

/** GET /api/knowledge/:id: one article and how often it was the closest match recently. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isArticleId(id)) return badRequest('記事番号の形式が正しくありません。');
  try {
    const article = await getArticle(id);
    return article ? Response.json(article) : notFound('この記事は見つかりませんでした。');
  } catch (e) {
    return errorResponse('article', e);
  }
}
