#!/usr/bin/env python3
"""SIGMED TV LAN Relay con SQLite para operación offline en Control de Citas."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sqlite3
import threading
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class RelayStore:
    """Almacenamiento SQLite thread-safe para snapshots de TV y eventos offline."""

    def __init__(self, db_path: str) -> None:
        self.db_path = db_path
        self._lock = threading.Lock()
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS screen_snapshots (
                    screen_code TEXT PRIMARY KEY,
                    device_id TEXT NOT NULL DEFAULT '',
                    secret TEXT NOT NULL DEFAULT '',
                    snapshot_json TEXT NOT NULL,
                    etag TEXT NOT NULL DEFAULT '',
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS pending_calls (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    client_event_id TEXT UNIQUE NOT NULL,
                    payload_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    synced_at TEXT
                );
                """
            )

    def upsert_snapshot(
        self,
        screen_code: str,
        snapshot_json: str,
        etag: str = "",
        device_id: str = "",
        secret: str = "",
    ) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO screen_snapshots (screen_code, device_id, secret, snapshot_json, etag, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(screen_code) DO UPDATE SET
                    device_id = CASE WHEN excluded.device_id != '' THEN excluded.device_id ELSE screen_snapshots.device_id END,
                    secret = CASE WHEN excluded.secret != '' THEN excluded.secret ELSE screen_snapshots.secret END,
                    snapshot_json = excluded.snapshot_json,
                    etag = excluded.etag,
                    updated_at = excluded.updated_at
                """,
                (screen_code, device_id, secret, snapshot_json, etag, utc_now_iso()),
            )

    def get_snapshot(self, screen_code: str) -> dict | None:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM screen_snapshots WHERE screen_code = ?",
                (screen_code,),
            ).fetchone()
            return dict(row) if row else None

    def list_screens(self) -> list[dict]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT screen_code, device_id, secret, etag, updated_at FROM screen_snapshots"
            ).fetchall()
            return [dict(r) for r in rows]

    def enqueue_call(self, payload: dict) -> str:
        event_id = str(payload.get("client_event_id") or uuid.uuid4())
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT OR IGNORE INTO pending_calls (client_event_id, payload_json, created_at)
                VALUES (?, ?, ?)
                """,
                (event_id, json.dumps(payload), utc_now_iso()),
            )
        return event_id

    def pending_calls(self) -> list[dict]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT id, client_event_id, payload_json, created_at FROM pending_calls WHERE synced_at IS NULL ORDER BY id ASC"
            ).fetchall()
            return [dict(r) for r in rows]

    def mark_synced(self, call_id: int) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                "UPDATE pending_calls SET synced_at = ? WHERE id = ?",
                (utc_now_iso(), call_id),
            )

    def apply_local_call(self, screen_code: str, payload: dict) -> dict | None:
        row = self.get_snapshot(screen_code)
        if not row:
            return None
        snap = json.loads(row["snapshot_json"])
        call_id = str(payload.get("client_event_id") or uuid.uuid4())
        snap["state"] = "PRIORITY"
        snap["priority"] = {
            "call_id": call_id,
            "specialty_id": payload.get("specialty_id", ""),
            "specialty": payload.get("specialty", "Consulta"),
            "room": payload.get("room", "Consultorio"),
            "token": payload.get("token", ""),
            "id_masked": payload.get("id_masked", ""),
            "name_masked": payload.get("name_masked", "Paciente"),
            "status": "LLAMADO",
        }
        snap["generated_at"] = utc_now_iso()
        new_json = json.dumps(snap, ensure_ascii=False)
        new_etag = f'"{hashlib.sha1(new_json.encode()).hexdigest()[:16]}"'
        self.upsert_snapshot(screen_code, new_json, etag=new_etag)
        return snap


def parse_device_header(auth_header: str) -> tuple[str, str]:
    if auth_header.startswith("Device ") and ":" in auth_header[7:]:
        device_id, secret = auth_header[7:].split(":", 1)
        return device_id.strip(), secret.strip()
    return "", ""


def make_handler(store: RelayStore, upstream_url: str, admin_token: str):
    upstream = upstream_url.rstrip("/")

    class RelayHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt: str, *args) -> None:
            print(f"[tv-relay] {self.address_string()} - {fmt % args}")

        def _send_json(
            self, status: int, body: dict | str, extra_headers: dict | None = None
        ) -> None:
            raw = (
                body.encode("utf-8")
                if isinstance(body, str)
                else json.dumps(body, ensure_ascii=False).encode("utf-8")
            )
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header(
                "Access-Control-Allow-Headers", "Authorization, Content-Type, If-None-Match"
            )
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            for k, v in (extra_headers or {}).items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(raw)

        def do_OPTIONS(self) -> None:
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header(
                "Access-Control-Allow-Headers", "Authorization, Content-Type, If-None-Match"
            )
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_GET(self) -> None:
            path = urlparse(self.path).path

            if path == "/api/relay/status/":
                screens = store.list_screens()
                pending = store.pending_calls()
                self._send_json(
                    200,
                    {
                        "status": "ok",
                        "upstream": upstream,
                        "cached_screens": len(screens),
                        "pending_sync_calls": len(pending),
                        "screens": [s["screen_code"] for s in screens],
                    },
                )
                return

            if path.startswith("/api/tv_signage/v1/screens/") and path.endswith("/snapshot/"):
                parts = path.strip("/").split("/")
                screen_code = parts[4] if len(parts) >= 6 else ""
                auth = self.headers.get("Authorization", "")
                device_id, secret = parse_device_header(auth)
                if_none_match = self.headers.get("If-None-Match", "")

                # Intentar upstream primero
                try:
                    req = urllib.request.Request(f"{upstream}{path}", method="GET")
                    if auth:
                        req.add_header("Authorization", auth)
                    if if_none_match:
                        req.add_header("If-None-Match", if_none_match)
                    with urllib.request.urlopen(req, timeout=3.0) as resp:
                        raw_body = resp.read().decode("utf-8")
                        etag = resp.headers.get("ETag", "")
                        store.upsert_snapshot(
                            screen_code,
                            raw_body,
                            etag=etag,
                            device_id=device_id,
                            secret=secret,
                        )
                        self._send_json(
                            200,
                            raw_body,
                            {"ETag": etag, "X-Relay-Mode": "upstream"} if etag else {"X-Relay-Mode": "upstream"},
                        )
                        return
                except urllib.error.HTTPError as err:
                    if err.code == 304:
                        self.send_response(304)
                        self.send_header("Access-Control-Allow-Origin", "*")
                        self.send_header("Content-Length", "0")
                        self.end_headers()
                        return
                    if err.code in (401, 403, 404):
                        self._send_json(err.code, {"detail": "Unauthorized"})
                        return
                except Exception:
                    pass

                # Fallback SQLite offline
                cached = store.get_snapshot(screen_code)
                if not cached:
                    self._send_json(503, {"detail": "Sin conexión y sin caché en SQLite"})
                    return
                if if_none_match and cached["etag"] and if_none_match == cached["etag"]:
                    self.send_response(304)
                    self.send_header("Access-Control-Allow-Origin", "*")
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                headers = {"X-Relay-Mode": "offline-sqlite"}
                if cached["etag"]:
                    headers["ETag"] = cached["etag"]
                self._send_json(200, cached["snapshot_json"], headers)
                return

            self._send_json(404, {"detail": "Not found"})

        def do_POST(self) -> None:
            path = urlparse(self.path).path
            length = int(self.headers.get("Content-Length") or 0)
            raw_body = self.rfile.read(length) if length > 0 else b"{}"
            try:
                payload = json.loads(raw_body.decode("utf-8") or "{}")
            except Exception:
                payload = {}

            if path.startswith("/api/tv_signage/v1/screens/") and path.endswith("/heartbeat/"):
                self._send_json(200, {"status": "ok", "mode": "relay"})
                return

            if path == "/api/relay/call-next/":
                screen_code = (payload.get("screen_code") or "").strip()
                if not screen_code:
                    self._send_json(400, {"detail": "screen_code es requerido"})
                    return
                event_id = store.enqueue_call(payload)
                updated = store.apply_local_call(screen_code, payload)
                self._send_json(
                    200,
                    {
                        "status": "queued",
                        "client_event_id": event_id,
                        "screen_updated": updated is not None,
                    },
                )
                return

            self._send_json(404, {"detail": "Not found"})

    return RelayHandler


def sync_loop(store: RelayStore, upstream_url: str, admin_token: str, interval_s: int) -> None:
    upstream = upstream_url.rstrip("/")
    while True:
        time.sleep(interval_s)
        # 1. Refrescar snapshots desde upstream para mantener SQLite caliente
        for screen in store.list_screens():
            if not screen["device_id"] or not screen["secret"]:
                continue
            code = screen["screen_code"]
            try:
                req = urllib.request.Request(
                    f"{upstream}/api/tv_signage/v1/screens/{code}/snapshot/",
                    method="GET",
                )
                req.add_header("Authorization", f"Device {screen['device_id']}:{screen['secret']}")
                with urllib.request.urlopen(req, timeout=4.0) as resp:
                    store.upsert_snapshot(
                        code,
                        resp.read().decode("utf-8"),
                        etag=resp.headers.get("ETag", ""),
                    )
            except Exception:
                pass

        # 2. Subir llamados pendientes si volvió internet y hay ADMIN_TOKEN
        if admin_token:
            for item in store.pending_calls():
                try:
                    req = urllib.request.Request(
                        f"{upstream}/api/tv_signage/v1/admin/tv-citas/queues/call-next/",
                        data=item["payload_json"].encode("utf-8"),
                        method="POST",
                    )
                    req.add_header("Content-Type", "application/json")
                    req.add_header("Authorization", f"Bearer {admin_token}")
                    with urllib.request.urlopen(req, timeout=4.0):
                        store.mark_synced(item["id"])
                except Exception:
                    break


def main() -> None:
    parser = argparse.ArgumentParser(description="SIGMED TV LAN Relay con SQLite")
    parser.add_argument(
        "--upstream",
        default=os.environ.get("SIGMED_UPSTREAM_URL", "https://sigmed-tachira.site"),
        help="URL del servidor central SIGMED",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=int(os.environ.get("SIGMED_RELAY_PORT", "8787")),
        help="Puerto HTTP local en LAN",
    )
    parser.add_argument(
        "--db",
        default=os.environ.get("SIGMED_RELAY_DB", "relay.db"),
        help="Ruta del archivo SQLite",
    )
    parser.add_argument(
        "--admin-token",
        default=os.environ.get("SIGMED_ADMIN_TOKEN", ""),
        help="Token Bearer opcional para sincronizar llamados offline al servidor central",
    )
    args = parser.parse_args()

    store = RelayStore(args.db)
    worker = threading.Thread(
        target=sync_loop,
        args=(store, args.upstream, args.admin_token, 15),
        daemon=True,
    )
    worker.start()

    server = ThreadingHTTPServer(("0.0.0.0", args.port), make_handler(store, args.upstream, args.admin_token))
    print(f"[tv-relay] Escuchando en http://0.0.0.0:{args.port} (upstream={args.upstream}, db={args.db})")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[tv-relay] Detenido.")
        server.server_close()


if __name__ == "__main__":
    main()
