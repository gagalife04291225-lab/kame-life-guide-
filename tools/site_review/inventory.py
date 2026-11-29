"""Collect public URL evidence independently from tracked HTML. Run from repository root."""
import argparse
import csv
import hashlib
import re
import subprocess
import threading
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urldefrag, urljoin, urlsplit
import xml.etree.ElementTree as ET

import requests
from bs4 import BeautifulSoup

ORIGIN = "https://kamelifeguide.com"
local = threading.local()


def fetch(url):
    if not hasattr(local, "session"):
        local.session = requests.Session()
    try:
        r = local.session.get(url, timeout=(6, 18))
        return r.status_code, r.url, r.content, r.headers.get("Content-Type", ""), ""
    except requests.RequestException as exc:
        return 0, url, b"", "", str(exc)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def write_table(path, fields, rows):
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fields, delimiter="\t", lineterminator="\n", quoting=csv.QUOTE_ALL)
        writer.writeheader()
        writer.writerows(rows)


def internal(url):
    return urlsplit(url).netloc == urlsplit(ORIGIN).netloc and url.startswith("https://")


def html_url(url):
    suffix = Path(urlsplit(url).path).suffix.lower()
    return internal(url) and suffix in ("", ".html", ".htm")


def source_file(url):
    path = urlsplit(url).path.lstrip("/")
    return path + "index.html" if not path or path.endswith("/") else path


def crawl(out, cache, extra):
    out.mkdir(parents=True, exist_ok=True)
    cache.mkdir(parents=True, exist_ok=True)
    sources = defaultdict(set)
    tracked = subprocess.check_output(["git", "ls-files", "*.html"], encoding="utf-8").splitlines()
    for file in tracked:
        sources[ORIGIN + "/" + file].add("main")
    maps = []
    for flavor in ("public", "main"):
        url = ORIGIN + "/sitemap.xml"
        if flavor == "public":
            code, final, body, _, error = fetch(url)
        else:
            code, final, body, error = 200, "sitemap.xml", Path("sitemap.xml").read_bytes(), ""
        try:
            if code != 200:
                raise ValueError(code)
            for element in ET.fromstring(body).findall(".//{*}loc"):
                sources[element.text.strip()].add("sitemap:" + flavor)
        except (ValueError, ET.ParseError) as exc:
            error = str(exc)
        maps.append(dict(source=flavor, location=final, status=code, sha256=digest(body), error=error))
    write_table(out / "sitemaps.tsv", maps[0], maps)
    sources[ORIGIN + "/"].add("entry")
    if extra:
        for url in extra.read_text(encoding="utf-8-sig").splitlines():
            if html_url(url):
                sources[urldefrag(url)[0]].add("rendered")
    rows = {}
    edges = set()
    def inspect(url):
        status, final, body, mime, error = fetch(url)
        h = digest(body)
        links = []
        canonical = ""
        if status == 200 and "html" in mime:
            (cache / h).write_bytes(body)
            doc = BeautifulSoup(body.decode("utf-8-sig", "replace"), "lxml")
            base = urljoin(final, doc.base.get("href", "")) if doc.base else final
            canonical_node = doc.select_one('link[rel~=canonical]')
            if canonical_node:
                canonical = urljoin(base, canonical_node.get("href", ""))
            for a in doc.select("a[href],area[href],iframe[src]"):
                target = urljoin(base, a.get("href", a.get("src", "")))
                if internal(target):
                    links.append(target)
        file = source_file(url)
        same = file in tracked and Path(file).read_bytes().replace(b"\r\n", b"\n") == body.replace(b"\r\n", b"\n")
        return dict(url=url, final=final, canonical=canonical, status=status, sha256=h, mime=mime,
                    file=file if file in tracked else "", main_equal=same, error=error), links
    with ThreadPoolExecutor(max_workers=6) as pool:
        while pending := sorted(set(sources) - set(rows)):
            for url, (row, links) in zip(pending, pool.map(inspect, pending)):
                rows[url] = row
                for target in links:
                    edges.add((url, target))
                    dest = urldefrag(target)[0]
                    if html_url(dest):
                        sources[dest].add("link")
    for url, row in rows.items():
        row["sources"] = ",".join(sorted(sources[url]))
        # Group only measured identical bytes and same canonical, or actual redirect.
        canonical = rows.get(row["canonical"])
        equivalent = (not urlsplit(url).query and canonical and canonical["status"] == row["status"] == 200
                      and canonical["sha256"] == row["sha256"])
        row["group"] = canonical["final"] if equivalent else url if urlsplit(url).query else row["final"]
    write_table(out / "urls.tsv", next(iter(rows.values())), [rows[k] for k in sorted(rows)])
    write_table(out / "links.tsv", ["from", "to"], ({"from": a, "to": b} for a,b in sorted(edges)))
    print(len(rows), "URLs,", len(set(r["group"] for r in rows.values())), "groups,", len(edges), "edges")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("out", type=Path)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--extra", type=Path)
    args = parser.parse_args()
    crawl(args.out, args.cache, args.extra)
