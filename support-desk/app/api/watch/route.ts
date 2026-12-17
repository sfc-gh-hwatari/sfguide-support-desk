import { errorResponse } from '@/lib/api-error';
import { getWatch } from '@/lib/desk';

export const dynamic = 'force-dynamic';

/** GET /api/watch: customers who contacted us 3+ times within 7 days in a negative tone. */
export async function GET() {
  try {
    return Response.json(await getWatch());
  } catch (e) {
    return errorResponse('watch', e);
  }
}
