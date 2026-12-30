#!/usr/bin/env python3
"""Writes one page for each short link in projects.json: go/<name>/index.html. Run it after every change to projects.json.
    python3 hub/build.py            write
    python3 hub/build.py --check    fail if the pages are out of date"""
import html, json, os, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cfg = json.load(open(os.path.join(ROOT, "hub", "projects.json"), encoding="utf-8"))
by = {p["id"]: p for p in cfg["projects"]}
PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{name}</title>
<meta name="description" content="{what}">
<link rel="canonical" href="{url}">
<noscript><meta http-equiv="refresh" content="0; url={url}"></noscript>
<link rel="stylesheet" href="/hub/hub.css">
</head>
<body data-name="{name}" data-url="{url}" data-other="{other}" data-from="{from_}" data-project="{project}" data-server="{server}">
<main class="go">
<h1>{name}</h1>
<p id="say" role="status">Opening {name}</p>
<div id="help" hidden>
<p><a class="btn" href="{url}">Try again</a></p>
<p><a href="/admin/#status">See which sites are working</a></p>
<p><a href="{support}">Ask for help on WhatsApp</a></p>
</div>
</main>
<script src="/hub/go.js"></script>
</body>
</html>
"""
want = {}
for r in cfg["redirects"]:
    p = by[r["project"]]
    want[r["from"]] = PAGE.format(**{k: html.escape(p.get(k, ""), quote=True) for k in ("name", "what", "url", "other")}, support=html.escape(cfg["support"], quote=True), from_=r["from"], project=r["project"], server=html.escape(cfg.get("server", ""), quote=True))
go = os.path.join(ROOT, "go")
if "--check" in sys.argv:
    have = {d: open(os.path.join(go, d, "index.html"), encoding="utf-8").read() for d in os.listdir(go)}
    sys.exit(0 if have == want else "go/ is out of date: run python3 hub/build.py")
shutil.rmtree(go, ignore_errors=True)
for name, page in want.items():
    os.makedirs(os.path.join(go, name))
    open(os.path.join(go, name, "index.html"), "w", encoding="utf-8").write(page)
print(len(want), "short links written")
