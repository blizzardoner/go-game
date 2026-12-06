from __future__ import annotations

import json
import mimetypes
import queue
import subprocess
import threading
import uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
KATAGO = ROOT / "engine" / "katago" / "katago.exe"
MODEL = ROOT / "engine" / "katago" / "model.bin.gz"
CONFIG = ROOT / "engine" / "katago" / "analysis_example.cfg"
COLUMNS = "ABCDEFGHJKLMNOPQRST"
VISITS = {"club": 80, "strong": 300, "master": 1000}


def gtp_to_point(move: str, size: int) -> int | None:
    if move.lower() == "pass":
        return None
    column_name = move[0].upper()
    if column_name not in COLUMNS[:size]:
        raise ValueError(f"Invalid GTP column: {move}")
    row_number = int(move[1:])
    if row_number < 1 or row_number > size:
        raise ValueError(f"Invalid GTP row: {move}")
    column = COLUMNS.index(column_name)
    row = size - row_number
    return row * size + column


def validate_payload(payload: dict[str, Any]) -> dict[str, Any]:
    size = payload.get("size")
    if size not in (9, 13, 19):
        raise ValueError("size must be 9, 13, or 19")
    level = payload.get("level", "strong")
    if level not in VISITS:
        raise ValueError("level must be club, strong, or master")
    moves = payload.get("moves", [])
    if not isinstance(moves, list):
        raise ValueError("moves must be a list")
    normalized_moves: list[list[str]] = []
    for move in moves:
        if not isinstance(move, dict) or move.get("color") not in ("black", "white"):
            raise ValueError("each move needs a valid color")
        coordinate = move.get("move")
        if not isinstance(coordinate, str):
            raise ValueError("each move needs a coordinate")
        if coordinate.lower() != "pass":
            gtp_to_point(coordinate, size)
        normalized_moves.append(["B" if move["color"] == "black" else "W", coordinate])
    komi = float(payload.get("komi", 7.5))
    return {"size": size, "level": level, "moves": normalized_moves, "komi": komi}


def format_analysis_response(response: dict[str, Any], size: int) -> dict[str, Any]:
    move_infos = response.get("moveInfos") or []
    best = move_infos[0] if move_infos else {"move": "pass", "visits": 0}
    root = response.get("rootInfo") or {}
    move = best.get("move", "pass")
    ownership = response.get("ownership")
    if not isinstance(ownership, list):
        ownership = []
    return {
        "point": gtp_to_point(move, size),
        "gtp": move,
        "visits": best.get("visits", 0),
        "winrate": root.get("winrate", best.get("winrate")),
        "scoreLead": root.get("scoreLead", best.get("scoreLead")),
        "currentPlayer": root.get("currentPlayer"),
        "ownership": ownership,
    }


class KataGoEngine:
    def __init__(self) -> None:
        if not KATAGO.exists() or not MODEL.exists() or not CONFIG.exists():
            raise FileNotFoundError("KataGo binary, model, or config is missing")
        self._lock = threading.Lock()
        self._responses: queue.Queue[dict[str, Any]] = queue.Queue()
        self._stderr = open(ROOT / "engine" / "katago" / "server.log", "a", encoding="utf-8")
        self._process = subprocess.Popen(
            [str(KATAGO), "analysis", "-model", str(MODEL), "-config", str(CONFIG)],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=self._stderr,
            text=True,
            bufsize=1,
            cwd=KATAGO.parent,
        )
        threading.Thread(target=self._read_stdout, daemon=True).start()

    def _read_stdout(self) -> None:
        assert self._process.stdout is not None
        for line in self._process.stdout:
            try:
                self._responses.put(json.loads(line))
            except json.JSONDecodeError:
                continue

    def analyze(self, payload: dict[str, Any], include_ownership: bool = False) -> dict[str, Any]:
        request = validate_payload(payload)
        request_id = uuid.uuid4().hex
        query = {
            "id": request_id,
            "moves": request["moves"],
            "rules": "chinese",
            "komi": request["komi"],
            "boardXSize": request["size"],
            "boardYSize": request["size"],
            "maxVisits": VISITS[request["level"]],
            "includeOwnership": include_ownership,
            "includePolicy": False,
        }
        with self._lock:
            if self._process.poll() is not None:
                raise RuntimeError("KataGo process exited")
            assert self._process.stdin is not None
            self._process.stdin.write(json.dumps(query, separators=(",", ":")) + "\n")
            self._process.stdin.flush()
            while True:
                response = self._responses.get(timeout=180)
                if response.get("id") == request_id and not response.get("isDuringSearch", False):
                    break
        return format_analysis_response(response, request["size"])

    def close(self) -> None:
        if self._process.poll() is None:
            self._process.terminate()
        self._stderr.close()


class Handler(SimpleHTTPRequestHandler):
    engine: KataGoEngine

    def do_POST(self) -> None:
        if self.path not in ("/api/ai/move", "/api/ai/analyze"):
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(length))
            result = self.engine.analyze(payload, include_ownership=self.path == "/api/ai/analyze")
            self._json(200, result)
        except (ValueError, json.JSONDecodeError) as error:
            self._json(400, {"error": str(error)})
        except Exception as error:
            self._json(503, {"error": str(error)})

    def do_GET(self) -> None:
        if self.path == "/api/health":
            self._json(200, {"status": "ok", "engine": "KataGo", "model": MODEL.name})
            return
        path = self.path.split("?", 1)[0]
        target = DIST / (path.lstrip("/") or "index.html")
        if not target.exists() or not target.is_file():
            target = DIST / "index.html"
        if not target.exists():
            self.send_error(404, "Run npm run build first")
            return
        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(target.name)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _json(self, status: int, value: dict[str, Any]) -> None:
        data = json.dumps(value, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, format: str, *args: object) -> None:
        print(f"[go-server] {format % args}")


def main() -> None:
    engine = KataGoEngine()
    Handler.engine = engine
    server = ThreadingHTTPServer(("0.0.0.0", 8080), Handler)
    print("Go server ready at http://127.0.0.1:8080")
    try:
        server.serve_forever()
    finally:
        engine.close()
        server.server_close()


if __name__ == "__main__":
    main()
