import json
import subprocess
import time
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "engine" / "katago"
command = [
    str(root / "katago.exe"),
    "analysis",
    "-model",
    str(root / "model.bin.gz"),
    "-config",
    str(root / "analysis_example.cfg"),
]
query = {
    "id": "smoke-9",
    "moves": [],
    "rules": "chinese",
    "komi": 7.5,
    "boardXSize": 9,
    "boardYSize": 9,
    "maxVisits": 50,
    "includePolicy": False,
}
started = time.perf_counter()
log = open(root / "smoke-test.log", "w", encoding="utf-8")
process = subprocess.Popen(
    command,
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    stderr=log,
    text=True,
    bufsize=1,
)
assert process.stdin is not None and process.stdout is not None
process.stdin.write(json.dumps(query) + "\n")
process.stdin.flush()
result = None
for line in process.stdout:
    try:
        candidate = json.loads(line)
    except json.JSONDecodeError:
        continue
    if candidate.get("id") == query["id"] and not candidate.get("isDuringSearch", False):
        result = candidate
        break
process.terminate()
process.wait(timeout=10)
log.close()
if result is None:
    raise SystemExit("KataGo returned no final analysis result")
print(json.dumps({
    "move": result["moveInfos"][0]["move"],
    "visits": result["moveInfos"][0]["visits"],
    "winrate": result["moveInfos"][0]["winrate"],
    "scoreLead": result["moveInfos"][0]["scoreLead"],
    "elapsedSeconds": round(time.perf_counter() - started, 2),
}))
