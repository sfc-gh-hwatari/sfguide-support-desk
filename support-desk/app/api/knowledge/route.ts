import { errorResponse } from '@/lib/api-error';
import { listArticles, searchKnowledge } from '@/lib/desk';
import { isProductId } from '@/lib/validate';

export const dynamic = 'force-dynamic';

/** GET /api/knowledge?q=&product=: Cortex Search hits, or every article when q is empty. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const query = (url.searchParams.get('q') ?? '').trim().slice(0, 200);
  const product = url.searchParams.get('product');
  try {
    if (!query) return Response.json({ articles: await listArticles() });
    return Response.json(await searchKnowledge(query, isProductId(product) ? product : null));
  } catch (e) {
    return errorResponse('knowledge', e);
  }
}
