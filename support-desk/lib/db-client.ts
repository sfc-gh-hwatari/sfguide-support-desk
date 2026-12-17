/**
 * The query client the server code uses. Normally the App Runtime SDK client (lib/snowflake.ts).
 * SUPPORT_DESK_SQL_BRIDGE (local development only) sends the same SQL and binds to
 * scripts/sql-bridge.py instead: with OAuth the Node driver would need a browser login per role.
 */
import { snowflake } from '@/lib/snowflake';

type Rows = { rows: Record<string, unknown>[] };

const BRIDGE = process.env.NODE_ENV === 'development' ? process.env.SUPPORT_DESK_SQL_BRIDGE : undefined;

export async function runQuery(sql: string, binds?: unknown[]): Promise<Rows> {
  if (!BRIDGE) {
    const result = await snowflake.query(sql, binds ? { binds: binds as never } : undefined);
    return { rows: result.rows as Record<string, unknown>[] };
  }
  const res = await fetch(BRIDGE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sql, binds: binds ?? [] }) });
  const data = (await res.json()) as Rows & { error?: string; errorCode?: string };
  if (!res.ok) throw Object.assign(new Error(data.error ?? 'query failed'), { details: { errorCode: data.errorCode } });
  return data;
}
