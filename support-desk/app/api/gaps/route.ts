import { errorResponse } from '@/lib/api-error';
import { getGaps } from '@/lib/desk';

export const dynamic = 'force-dynamic';

/** GET /api/gaps: topics no article answers, articles to review, and saved drafts. */
export async function GET() {
  try {
    return Response.json(await getGaps());
  } catch (e) {
    return errorResponse('gaps', e);
  }
}
