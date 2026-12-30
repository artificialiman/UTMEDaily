#!/usr/bin/env python3
"""Asks every project address if it is up and keeps the record: hub-log.json, on the branch `hub-log`.
Run by .github/workflows/hub-watch.yml.   python3 hub/watch.py <log file>"""
import json, os, sys, time, urllib.request
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEEP_EVENTS, KEEP_DAYS = 300, 90


def ask(url):
    """(up, status or reason, milliseconds). Two tries, so one lost packet is not written down as an outage."""
    why = ""
    for attempt in range(2):
        t = time.time()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "grantappai-hub-watch", "Cache-Control": "no-cache"})
            with urllib.request.urlopen(req, timeout=20) as r:
                r.read(2048)
                return True, r.status, round((time.time() - t) * 1000)
        except urllib.error.HTTPError as e:
            why = "HTTP %d" % e.code
        except Exception as e:
            why = type(getattr(e, "reason", e)).__name__
        if attempt == 0:
            time.sleep(10)
    return False, why, None


def record(log, now, results):
    """Adds one round of checks to the log. An event is written only when a project goes down or comes back."""
    stamp, day = now.strftime("%Y-%m-%dT%H:%MZ"), now.strftime("%Y-%m-%d")
    sites, days, events = log.setdefault("sites", {}), log.setdefault("days", {}), log.setdefault("events", [])
    for pid, (up, note, ms) in results.items():
        old = sites.get(pid)
        if old is None or old["up"] != up:
            if old is not None or not up:
                events.insert(0, {"at": stamp, "id": pid, "up": up, "note": str(note)})
            since = stamp
        else:
            since = old["since"]
        sites[pid] = {"up": up, "since": since, "ms": ms, "note": str(note)}
        line = log.setdefault("series", {}).setdefault(pid, [])
        line.append([int(now.timestamp() // 60), ms if up else -1])
        log["series"][pid] = [r for r in line if r[0] > now.timestamp() / 60 - 1440]
        d = days.setdefault(day, {}).setdefault(pid, [0, 0])
        d[0] += 1
        d[1] += up
    for pid in [p for p in sites if p not in results]:
        del sites[pid]
        log.get("series", {}).pop(pid, None)
    first = (now - timedelta(days=KEEP_DAYS)).strftime("%Y-%m-%d")
    log["days"] = {k: v for k, v in sorted(days.items()) if k > first}
    log["events"], log["checked"] = events[:KEEP_EVENTS], stamp
    return log


if __name__ == "__main__":
    path = sys.argv[1]
    cfg = json.load(open(os.path.join(ROOT, "hub", "projects.json"), encoding="utf-8"))
    log = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    results = {p["id"]: ask(p["url"]) for p in cfg["projects"]}
    json.dump(record(log, datetime.now(timezone.utc), results), open(path, "w", encoding="utf-8"), separators=(",", ":"))
    for k, v in results.items():
        print(k, *v)
