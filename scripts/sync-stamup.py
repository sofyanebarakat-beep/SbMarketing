#!/usr/bin/env python3
"""Build the Stamup site (stamup.app) from this repo and publish it.

Stamup is the loyalty card product: the landing pages (5 languages), the shop dashboard, the customer card
and the super admin. This repo stays the source of truth: the pages keep their paths here and on
www.sbmarketing.fr (where js/stamup.js forwards visitors once Stamup is live). This script copies them,
with the files they use, into the GitHub Pages repo sofyanebarakat-beep/stamup, adds the Stamup-only files
from stamup/, gives the French pages short paths (/, /tarifs/, /inscription/), points canonical and
language links at Stamup, and sends links to SB Marketing pages (blog, contact, privacy…) to www.

Usage: python3 scripts/sync-stamup.py [--no-push] [checkout-dir]
"""
import json, os, re, shutil, subprocess, sys, tempfile
from urllib.parse import urljoin

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_TOKEN = os.environ.get("STAMUP_DEPLOY_TOKEN", "").strip()
REPO = f"https://x-access-token:{_TOKEN}@github.com/sofyanebarakat-beep/stamup.git" if _TOKEN else "https://github.com/sofyanebarakat-beep/stamup.git"
WWW, HOME = "https://www.sbmarketing.fr", "https://stamup.app"

# Directories copied as they are.
DIRS = ["loyalty", "carte-fidelite-digitale", "en/digital-loyalty-card", "es/tarjeta-fidelizacion-digital",
        "it/carta-fedelta-digitale", "de/digitale-kundenkarte", "css", "fonts", "images/stamup-brand"]
# French pages that also get a short path on Stamup.
SHORT = {"/carte-fidelite-digitale/": "/", "/carte-fidelite-digitale/tarifs/": "/tarifs/",
         "/carte-fidelite-digitale/inscription/": "/inscription/"}
# First path segments that exist on Stamup; any other site link goes to www.sbmarketing.fr.
LOCAL = ("/loyalty/", "/carte-fidelite-digitale/", "/en/digital-loyalty-card/", "/es/tarjeta-fidelizacion-digital/",
         "/it/carta-fedelta-digitale/", "/de/digitale-kundenkarte/", "/images/", "/css/", "/js/", "/fonts/",
         "/tarifs/", "/inscription/", "/connexion/", "/dashboard/", "/admin/", "/carte/")
PAGES = ["/", "/tarifs/", "/inscription/", "/en/digital-loyalty-card/", "/en/digital-loyalty-card/pricing/",
         "/en/digital-loyalty-card/signup/", "/es/tarjeta-fidelizacion-digital/", "/es/tarjeta-fidelizacion-digital/registro/",
         "/it/carta-fedelta-digitale/", "/it/carta-fedelta-digitale/iscrizione/", "/de/digitale-kundenkarte/",
         "/de/digitale-kundenkarte/anmeldung/"]
TEXT = (".html", ".js", ".css", ".json", ".txt", ".xml", ".svg")


def run(*cmd, cwd=None):
    print("+", " ".join(cmd))
    subprocess.run(cmd, cwd=cwd, check=True)


def stamup_url(path):
    """The Stamup URL of a page path that lives on Stamup."""
    base, rest = re.match(r"([^?#]*)(.*)", path).groups()
    return SHORT.get(base, base) + rest


def rewrite_html(html, page):
    """Links of one HTML page served at `page` on Stamup."""
    # Relative references (css/…, ../signup.js) become absolute, so the short copies still find them.
    def absolute(m):
        attr, url = m.group(1), m.group(2)
        if re.match(r"^(/|[a-z][a-z0-9+.-]*:|#|\{|')", url, re.I) or not url:
            return m.group(0)
        return f'{attr}="{urljoin(page, url)}"'
    html = re.sub(r'\b(href|src)="([^"]*)"', absolute, html)
    # Full URLs of pages now on Stamup (canonical, hreflang, og:url, schema).
    def full(m):
        path = m.group(1)
        return HOME + stamup_url(path) if path.startswith(LOCAL) else m.group(0)
    html = re.sub(r"https://www\.sbmarketing\.fr(/[^\"'\s<>)]*)", full, html)
    # Site-relative links: short paths for the French pages, www for SB Marketing pages.
    def link(m):
        url = m.group(1)
        if url.startswith("/en/digital-loyalty-card/signup/"):
            rest = url[len("/en/digital-loyalty-card/signup/"):]
            qs = rest[1:] if rest.startswith("?") else ""
            return 'href="/loyalty/?lang=en' + (("&" + qs) if qs else "") + '#register"'
        if url.startswith(LOCAL) or url == "/" or url.startswith(("/?", "/#")):
            return f'href="{stamup_url(url)}"'
        return f'href="{WWW}{url}"'
    html = re.sub(r'href="(/[^"/][^"]*|/)"', lambda m: link(m) if not m.group(1).startswith("//") else m.group(0), html)
    return html


def fix_structured_data(html):
    """JSON-LD of a public Stamup page: breadcrumbs stay on stamup.app, and the page belongs to the Stamup website."""
    def fix(m):
        data = json.loads(m.group(2))
        graph = data.get("@graph")
        if not isinstance(graph, list):
            return m.group(0)
        out = []
        for node in graph:
            if node.get("@type") == "BreadcrumbList":
                items = [i for i in node.get("itemListElement", []) if str(i.get("item", "")).startswith(HOME)]
                if len(items) < 2:
                    continue
                for n, item in enumerate(items, 1):
                    item["position"] = n
                node["itemListElement"] = items
            if node.get("@type") == "WebPage":
                node["isPartOf"] = {"@id": HOME + "/#website"}
            out.append(node)
        if not any(n.get("@type") == "WebSite" for n in out):
            lang = next((n.get("inLanguage") for n in out if n.get("inLanguage")), "fr")
            out.insert(0, {"@type": "WebSite", "@id": HOME + "/#website", "url": HOME + "/", "name": "Stamup",
                           "inLanguage": lang, "publisher": {"@id": WWW + "/#organization"}})
        data["@graph"] = out
        return m.group(1) + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + m.group(3)
    return re.sub(r'(<script type="application/ld\+json">)(.*?)(</script>)', fix, html, flags=re.S)


def sitemap(dest):
    """Indexable pages only (no noindex), with their language versions and the date their source last changed."""
    source = {short: long for long, short in SHORT.items()}
    rows = []
    for p in PAGES:
        f = os.path.join(dest, p.strip("/"), "index.html")
        if not os.path.isfile(f):
            continue
        html = open(f, encoding="utf-8").read()
        robots = re.search(r'<meta name="robots" content="([^"]*)"', html)
        if robots and "noindex" in robots.group(1):
            continue
        src = os.path.join(ROOT, source.get(p, p).strip("/"), "index.html")
        day = subprocess.run(["git", "log", "-1", "--format=%cs", "--", src], cwd=ROOT, capture_output=True, text=True).stdout.strip()
        links = "".join(f'\n    <xhtml:link rel="alternate" hreflang="{lang}" href="{href}"/>'
                        for lang, href in re.findall(r'<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">', html))
        rows.append(f"  <url>\n    <loc>{HOME}{p}</loc>" + (f"\n    <lastmod>{day}</lastmod>" if day else "") + links + "\n  </url>\n")
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
            'xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + "".join(rows) + "</urlset>\n")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    push = "--no-push" not in sys.argv
    dest = args[0] if args else os.path.join(tempfile.mkdtemp(prefix="stamup-"), "stamup")
    if not os.path.isdir(os.path.join(dest, ".git")):
        run("git", "clone", "--depth", "1", REPO, dest)
    elif push:
        run("git", "pull", "--ff-only", cwd=dest)
    for name in os.listdir(dest):
        if name != ".git":
            p = os.path.join(dest, name)
            shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)

    for d in DIRS:
        shutil.copytree(os.path.join(ROOT, d), os.path.join(dest, d))
    # Short French pages.
    for long_path, short in SHORT.items():
        src = os.path.join(ROOT, long_path.strip("/"), "index.html")
        out = os.path.join(dest, short.strip("/"), "index.html")
        os.makedirs(os.path.dirname(out), exist_ok=True)
        html = open(src, encoding="utf-8").read()
        # Resolve the page's relative links against its long path, then serve it at the short one.
        html = re.sub(r'\b(href|src)="(?!/|[a-z][a-z0-9+.-]*:|#|\{|\')([^"]+)"', lambda m: f'{m.group(1)}="{urljoin(long_path, m.group(2))}"', html)
        open(out, "w", encoding="utf-8").write(html)

    # Rebuild mobile OTA bundle (Android & iOS live updates) if Node is available.
    ota_script = os.path.join(ROOT, "mobile", "stamup-merchant", "scripts", "build-ota.mjs")
    if os.path.isfile(ota_script) and shutil.which("node"):
        run("node", ota_script, cwd=ROOT)

    # Stamup-only files (including app-update/bundle.zip & latest.json).
    shutil.copytree(os.path.join(ROOT, "stamup"), dest, dirs_exist_ok=True)

    # Scripts and images the copied files use.
    texts = []
    for base, _, files in os.walk(dest):
        if "/.git" in base:
            continue
        texts += [os.path.join(base, f) for f in files if f.endswith(TEXT)]
    blob = "\n".join(open(f, encoding="utf-8", errors="ignore").read() for f in texts)
    for kind in ("js", "images"):
        for ref in sorted(set(re.findall(r"/" + kind + r"/[\w./%-]+\.\w+", blob))):
            src = os.path.join(ROOT, ref.lstrip("/"))
            if os.path.isfile(src):
                out = os.path.join(dest, ref.lstrip("/"))
                os.makedirs(os.path.dirname(out), exist_ok=True)
                shutil.copy2(src, out)
    # Images and fonts the stylesheets use, by relative path.
    for base, _, files in os.walk(os.path.join(dest, "css")):
        for f in files:
            for ref in re.findall(r"url\(['\"]?(\.\./[^'\")?#]+)", open(os.path.join(base, f), encoding="utf-8", errors="ignore").read()):
                src = os.path.normpath(os.path.join(ROOT, "css", ref))
                if os.path.isfile(src):
                    out = os.path.join(dest, os.path.relpath(src, ROOT))
                    os.makedirs(os.path.dirname(out), exist_ok=True)
                    shutil.copy2(src, out)

    # Links in every HTML page.
    for base, _, files in os.walk(dest):
        if "/.git" in base:
            continue
        for f in files:
            if f.endswith(".html"):
                p = os.path.join(base, f)
                rel = os.path.relpath(base, dest)
                page = "/" if rel == "." else "/" + rel + "/"
                html = open(p, encoding="utf-8").read()
                new = rewrite_html(html, page)
                if new != html:
                    open(p, "w", encoding="utf-8").write(new)

    # Forward legacy English signup URL directly to the new animated /loyalty/?lang=en#register screen.
    en_signup = os.path.join(dest, "en", "digital-loyalty-card", "signup", "index.html")
    if os.path.isfile(en_signup):
        open(en_signup, "w", encoding="utf-8").write(
            '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow">'
            '<title>Register your business — Stamup</title>'
            '<script>(function(){var q=location.search?location.search.slice(1):"";'
            'location.replace("/loyalty/?lang=en"+(q?"&"+q:"")+"#register");})();</script>'
            '<meta http-equiv="refresh" content="0;url=/loyalty/?lang=en#register"></head><body></body></html>\n'
        )

    # Search engine data of the public pages, then the sitemap built from them.
    for p in PAGES:
        f = os.path.join(dest, p.strip("/"), "index.html")
        if os.path.isfile(f):
            html = open(f, encoding="utf-8").read()
            new = fix_structured_data(html)
            if new != html:
                open(f, "w", encoding="utf-8").write(new)
    open(os.path.join(dest, "sitemap.xml"), "w").write(sitemap(dest))

    run("git", "add", "-A", cwd=dest)
    if subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=dest).returncode == 0:
        print("Stamup is already up to date.")
        return
    sha = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    run("git", "commit", "-q", "-m", f"Sync from SbMarketing {sha}", cwd=dest)
    if push:
        run("git", "push", "origin", "HEAD:main", cwd=dest)
    print("Stamup site in", dest)


if __name__ == "__main__":
    main()
