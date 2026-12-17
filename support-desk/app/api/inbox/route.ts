import { errorResponse } from '@/lib/api-error';
import { getInbox } from '@/lib/desk';

export const dynamic = 'force-dynamic';

/** GET /api/inbox: open tickets in priority order, with status counts. */
export async function GET() {
  try {
    return Response.json(await getInbox());
  } catch (e) {
    return errorResponse('inbox', e);
  }
}
