import { badRequest, errorResponse, readJson } from '@/lib/api-error';
import { actOnTicket, type ActionInput } from '@/lib/desk';
import { isTicketId, notFound } from '@/lib/validate';

export const dynamic = 'force-dynamic';

const ACTIONS = ['REPLY', 'ASSIGN', 'ESCALATE', 'HOLD', 'RESOLVE'] as const;

/** POST /api/tickets/:id/actions { action, body?, assigneeId? }: one row in CORE.TICKET_ACTIONS. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isTicketId(id)) return badRequest('問い合わせ番号の形式が正しくありません。');
  const b = await readJson(req);
  const action = b?.action;
  if (typeof action !== 'string' || !(ACTIONS as readonly string[]).includes(action)) return badRequest('操作の種類が正しくありません。');
  const body = typeof b?.body === 'string' ? b.body.trim().slice(0, 4000) : undefined;
  if (action === 'REPLY' && !body) return badRequest('返信の本文を入力してください。');
  const assigneeId = typeof b?.assigneeId === 'string' && /^A0[1-8]$/.test(b.assigneeId) ? b.assigneeId : undefined;
  try {
    const result = await actOnTicket(id, { action: action as ActionInput['action'], body, assigneeId });
    return result ? Response.json(result) : notFound('この問い合わせは見つかりませんでした。');
  } catch (e) {
    return errorResponse('action', e);
  }
}
