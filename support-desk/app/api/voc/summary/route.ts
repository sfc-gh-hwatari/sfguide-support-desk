import { badRequest, errorResponse, readJson } from '@/lib/api-error';
import { getVocSummary } from '@/lib/desk';
import { isProductId, weekIndex } from '@/lib/validate';

export const dynamic = 'force-dynamic';

/** POST /api/voc/summary { week, product }: AI_AGG over the week's inquiries (cached in CORE.VOC_SUMMARIES). */
export async function POST(req: Request) {
  const b = await readJson(req);
  const week = weekIndex(b?.week);
  const product = b?.product;
  if (week === null || !isProductId(product)) return badRequest('週と製品を選んでください。');
  try {
    return Response.json(await getVocSummary(week, product));
  } catch (e) {
    return errorResponse('voc-summary', e);
  }
}
