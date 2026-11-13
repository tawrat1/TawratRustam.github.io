#!/usr/bin/env python3
"""Collect public business contact details (phone / email) from UK wholesaler websites.

Polite by design:
  * checks each site's robots.txt and skips pages it disallows
  * waits DELAY_SECONDS between every request
  * only fetches the given homepage plus one same-site "contact" page
  * identifies itself with a plain User-Agent

Standard library only (no requests/bs4 needed).

Usage:
  python3 tools/scrape_wholesalers.py                     # uses TARGET_URLS below
  python3 tools/scrape_wholesalers.py https://a.co.uk ... # or pass URLs
Writes uk_wholesalers.csv (Name, Website, Phones, Emails, Contact page, Note).
"""
import csv
import os
import re
import ssl
import sys
import time
import urllib.error
import urllib.request
import urllib.robotparser
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

TARGET_URLS = [
    "https://www.thewholesaler.co.uk/",
    "https://www.efghousewares.co.uk/",
    "https://directjanitorialsolutions.co.uk/",
]
USER_AGENT = "ScanStockDirectoryBot/1.0 (supplier directory; low-rate)"
DELAY_SECONDS = 2
TIMEOUT = 15
OUTPUT = "uk_wholesalers.csv"

# python.org builds on macOS ship without root certs; fall back to the system bundle
# rather than ever disabling verification.
SSL_CTX = ssl.create_default_context()
if not SSL_CTX.get_ca_certs() and os.path.exists("/etc/ssl/cert.pem"):
    SSL_CTX = ssl.create_default_context(cafile="/etc/ssl/cert.pem")

# UK numbers: +44 / 0044 / 0, then 9-10 digits, allowing spaces, dots, dashes, brackets.
PHONE_RE = re.compile(r"(?<![\d+])(?:\+44\s?\(?0?\)?|0044\s?|0)(?:[\s.\-()]*\d){9,10}(?!\d)")
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
NOT_EMAIL_SUFFIXES = (".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".css", ".js")


class PageParser(HTMLParser):
    """Collects visible text, <title>, links (with their text) and mailto:/tel: hrefs."""

    def __init__(self):
        super().__init__()
        self.text, self.links, self.title = [], [], ""
        self._skip = 0
        self._in_title = False
        self._link = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("script", "style", "noscript"):
            self._skip += 1
        elif tag == "title":
            self._in_title = True
        elif tag == "a" and a.get("href"):
            self._link = [a["href"], ""]

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript") and self._skip:
            self._skip -= 1
        elif tag == "title":
            self._in_title = False
        elif tag == "a" and self._link:
            self.links.append(tuple(self._link))
            self._link = None

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        if self._skip:
            return
        self.text.append(data)
        if self._link:
            self._link[1] += data


_robots = {}
_last_request = [0.0]


def allowed(url):
    root = "{0.scheme}://{0.netloc}".format(urlparse(url))
    if root not in _robots:
        rp = urllib.robotparser.RobotFileParser(root + "/robots.txt")
        try:
            polite_wait()
            req = urllib.request.Request(root + "/robots.txt", headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=TIMEOUT, context=SSL_CTX) as r:
                rp.parse(r.read().decode("utf-8", "replace").splitlines())
        except urllib.error.HTTPError as e:
            # 401/403 on robots.txt = treat whole site as off-limits; 404 = no rules
            rp.parse(["User-agent: *", "Disallow: /"] if e.code in (401, 403) else [])
        except Exception:
            rp.parse([])
        _robots[root] = rp
    return _robots[root].can_fetch(USER_AGENT, url)


def polite_wait():
    gap = time.time() - _last_request[0]
    if gap < DELAY_SECONDS:
        time.sleep(DELAY_SECONDS - gap)
    _last_request[0] = time.time()


def fetch(url):
    polite_wait()
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html"})
    with urllib.request.urlopen(req, timeout=TIMEOUT, context=SSL_CTX) as r:
        if "html" not in (r.headers.get("Content-Type") or ""):
            raise ValueError("not an HTML page")
        charset = r.headers.get_content_charset() or "utf-8"
        return r.geturl(), r.read(2_000_000).decode(charset, "replace")


def normalise_phone(raw):
    d = re.sub(r"\D", "", raw.replace("(0)", ""))
    if d.startswith("0044"):
        d = d[4:]
    elif d.startswith("44"):
        d = d[2:]
    elif d.startswith("0"):
        d = d[1:]
    if len(d) not in (9, 10) or d[0] not in "123578":  # UK geographic, non-geo, mobile prefixes
        return None
    d = "0" + d
    if d.startswith("02"):                       # 020 7946 0000
        return f"{d[:3]} {d[3:7]} {d[7:]}"
    if d.startswith(("01", "07")):               # 01707 377757 / 07700 900123
        return f"{d[:5]} {d[5:]}"
    return f"{d[:4]} {d[4:7]} {d[7:]}"           # 0800 123 4567, 0330 ...


def extract(parser):
    text = " ".join(parser.text)
    hrefs = [h for h, _ in parser.links]
    phones = {normalise_phone(p) for p in PHONE_RE.findall(text)}
    phones |= {normalise_phone(h[4:]) for h in hrefs if h.lower().startswith("tel:")}
    emails = set(EMAIL_RE.findall(text))
    emails |= {h[7:].split("?")[0] for h in hrefs if h.lower().startswith("mailto:")}
    emails = {e.strip().lower() for e in emails if e and not e.lower().endswith(NOT_EMAIL_SUFFIXES)}
    return {p for p in phones if p}, emails


def scrape(url):
    row = {"Name": "", "Website": url, "Phones": "", "Emails": "", "Contact page": "", "Note": ""}
    if not allowed(url):
        row["Note"] = "skipped: robots.txt disallows"
        return row
    final_url, html = fetch(url)
    p = PageParser()
    p.feed(html)
    row["Name"] = re.sub(r"\s+", " ", p.title).strip()[:120]
    phones, emails = extract(p)

    site = urlparse(final_url).netloc
    for href, label in p.links:
        target = urljoin(final_url, href)
        if urlparse(target).netloc != site:
            continue
        if "contact" in label.lower() or "contact" in urlparse(target).path.lower():
            if allowed(target):
                try:
                    _, chtml = fetch(target)
                    cp = PageParser()
                    cp.feed(chtml)
                    ph, em = extract(cp)
                    phones |= ph
                    emails |= em
                    row["Contact page"] = target
                except Exception as e:
                    row["Note"] = f"contact page failed: {e}"
            else:
                row["Note"] = "contact page disallowed by robots.txt"
            break

    row["Phones"] = ", ".join(sorted(phones))
    row["Emails"] = ", ".join(sorted(emails))
    return row


def main(urls):
    results = []
    for url in urls:
        try:
            row = scrape(url)
        except Exception as e:
            row = {"Name": "", "Website": url, "Phones": "", "Emails": "", "Contact page": "", "Note": f"failed: {e}"}
        print(f"{url}\n  phones: {row['Phones'] or '-'}\n  emails: {row['Emails'] or '-'}" + (f"\n  note: {row['Note']}" if row["Note"] else ""))
        results.append(row)
    with open(OUTPUT, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["Name", "Website", "Phones", "Emails", "Contact page", "Note"])
        w.writeheader()
        w.writerows(results)
    print(f"\nWrote {len(results)} rows to {OUTPUT}")


if __name__ == "__main__":
    main(sys.argv[1:] or TARGET_URLS)
