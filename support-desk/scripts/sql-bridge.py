"""Local development aid: serve SQL for `npm run dev` through the Snowflake CLI's Python connector.

Use it only when the Node driver would wait for a browser login: with OAuth, a token is scoped to
one role, so `SNOWFLAKE_ROLE=SUPPORT_DESK_APP_ROLE npm run dev` asks for a new login. This bridge
reuses the CLI's session, switches to the app role (secondary roles off), and runs the very same
SQL and binds as lib/sql.ts. The deployed app (App Runtime) never uses it.

    <snowflake-cli python> scripts/sql-bridge.py --connection <name> --role SUPPORT_DESK_APP_ROLE \
        --warehouse SUPPORT_DESK_WH --port 3599
    SUPPORT_DESK_SQL_BRIDGE=http://127.0.0.1:3599 npm run dev

It listens on 127.0.0.1 only.
"""
import argparse
import datetime
import decimal
import json
import queue
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import snowflake.connector

parser = argparse.ArgumentParser()
parser.add_argument("--connection", required=True)
parser.add_argument("--role", required=True)
parser.add_argument("--warehouse", required=True)
parser.add_argument("--port", type=int, default=3599)
parser.add_argument("--pool", type=int, default=4)
args = parser.parse_args()

snowflake.connector.paramstyle = "qmark"
POOL = queue.Queue()
for _ in range(args.pool):
    c = snowflake.connector.connect(connection_name=args.connection, client_store_temporary_credential=True)
    cur = c.cursor()
    cur.execute(f'USE ROLE "{args.role}"')
    # Only the app role's own grants count, as in the deployed app.
    cur.execute("USE SECONDARY ROLES NONE")
    cur.execute(f'USE WAREHOUSE "{args.warehouse}"')
    role = cur.execute("SELECT CURRENT_ROLE()").fetchone()[0]
    POOL.put(c)
print(f"connected {args.pool} sessions as role {role}", flush=True)


def plain(v):
    if isinstance(v, decimal.Decimal):
        return str(v)
    if isinstance(v, (datetime.datetime, datetime.date, datetime.time)):
        return v.isoformat(sep=" ") if isinstance(v, datetime.datetime) else v.isoformat()
    if isinstance(v, (bytes, bytearray)):
        return v.hex()
    return v


class Handler(BaseHTTPRequestHandler):
    # Keep-alive: Node's fetch reuses connections.
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
        sql, binds = body.get("sql", ""), body.get("binds") or []
        conn = POOL.get()
        try:
            cur = conn.cursor(snowflake.connector.DictCursor)
            cur.execute(sql, binds)
            rows = [{k: plain(v) for k, v in r.items()} for r in cur.fetchall()] if cur.description else []
            out, code = {"rows": rows}, 200
        except snowflake.connector.errors.ProgrammingError as e:
            out, code = {"error": str(e.msg), "errorCode": str(e.errno).zfill(6)}, 500
        except Exception as e:  # noqa: BLE001
            out, code = {"error": str(e)}, 500
        finally:
            POOL.put(conn)
        data = json.dumps(out, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 64


Server(("127.0.0.1", args.port), Handler).serve_forever()
