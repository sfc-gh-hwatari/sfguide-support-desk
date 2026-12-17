import { badRequest, errorResponse } from '@/lib/api-error';
import { getVocQuotes } from '@/lib/desk';
import { isProductId, weekIndex } from '@/lib/validate';

export const dynamic = 'force-dynamic';

/** GET /api/voc/quotes?week=&product=: what customers wrote that week (masked by AI_REDACT). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const week = weekIndex(url.searchParams.get('week'));
  const product = url.searchParams.get('product');
  if (week === null || !isProductId(product)) return badRequest('週と製品を選んでください。');
  try {
    return Response.json(await getVocQuotes(week, product));
  } catch (e) {
    return errorResponse('voc-quotes', e);
  }
}
