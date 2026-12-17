import { errorResponse } from '@/lib/api-error';
import { getOps } from '@/lib/desk';

export const dynamic = 'force-dynamic';

/** GET /api/ops: first response, resolution, backlog, CSAT and SLA breaches. */
export async function GET() {
  try {
    return Response.json(await getOps());
  } catch (e) {
    return errorResponse('ops', e);
  }
}
