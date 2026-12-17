import { errorResponse } from '@/lib/api-error';
import { getVoc } from '@/lib/desk';

export const dynamic = 'force-dynamic';

/** GET /api/voc: weekly volume by category, sentiment trend and emerging issues. */
export async function GET() {
  try {
    return Response.json(await getVoc());
  } catch (e) {
    return errorResponse('voc', e);
  }
}
