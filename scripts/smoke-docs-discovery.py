"""Check a local build or an explicitly supplied HTTPS docs host without JavaScript."""

import argparse
import json
import re
import socket
import subprocess
import time
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import URLError
from urllib.parse import parse_qs, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from xml.etree import ElementTree

DOCS = Path(__file__).resolve().parents[1] / "apps" / "docs"
PRIORITY = {
    "/": "Turn GitHub stats or your own data into images for READMEs and slides.",
    "/docs": "Profile Bits handbook",
    "/docs/configuration": "Configuration and export",
    "/docs/generator": "Render a card",
    "/docs/github": "GitHub pack",
    "/docs/playground": "Copy the repository files",
    "/docs/quickstart": "Add the images to your README",
    "/generate/catalog": "Browse widgets for cards and dashboards",
    "/generate/github/stats": "Example output using sample data",
    "/generate/showcase": "These cards use sample data",
}
GUIDE_LINKS = {
    "/docs/configuration",
    "/docs/generator",
    "/docs/github",
    "/docs/playground",
    "/docs/quickstart",
    "/generate/catalog",
    "/generate/showcase",
}
CRAWLER = "Mozilla/5.0 (compatible; Bingbot/2.0)"
BROWSER = "Mozilla/5.0"
VOID = {
    "area",
    "base",
    "br",
    "col",
    "embed",
    "hr",
    "img",
    "input",
    "link",
    "meta",
    "param",
    "source",
    "track",
    "wbr",
}


class Document(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.stack = []
        self.text = []
        self.links = set()
        self.metadata = {}
        self.canonicals = []
        self.title_text = []
        self.json_ld = []
        self.feed(html)

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == "meta" and (key := attrs.get("name") or attrs.get("property")):
            self.metadata.setdefault(key.lower(), []).append(attrs.get("content", ""))
        if tag == "link" and "canonical" in (attrs.get("rel") or "").lower().split():
            self.canonicals.append(attrs.get("href"))
        if tag not in VOID:
            hidden = bool(self.stack and self.stack[-1][1]) or (
                "hidden" in attrs
                or tag in {"head", "script", "style", "template", "noscript"}
            )
            is_json_ld = tag == "script" and attrs.get("type") == "application/ld+json"
            self.stack.append((tag, hidden, is_json_ld))
            if tag == "a" and not hidden and attrs.get("href"):
                self.links.add(attrs["href"])

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        self.handle_endtag(tag)

    def handle_endtag(self, tag):
        for idx in range(len(self.stack) - 1, -1, -1):
            if self.stack[idx][0] == tag:
                del self.stack[idx:]
                break

    def handle_data(self, data):
        if self.stack and self.stack[-1][0] == "title":
            self.title_text.append(data)
        elif self.stack and self.stack[-1][2]:
            self.json_ld.append(json.loads(data))
        elif self.stack and not self.stack[-1][1]:
            self.text.append(data)

    @property
    def visible_text(self):
        return " ".join("".join(self.text).split())


class KeepRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


OPENER = build_opener(KeepRedirects())


def get(base, path, agent=CRAWLER):
    try:
        response = OPENER.open(
            Request(f"{base}{path}", headers={"User-Agent": agent}), timeout=8
        )
    except URLError as error:
        if not hasattr(error, "code"):
            raise
        response = error
    with response:
        return response.code, response.headers, response.read()


def check_robots(body, origin):
    # The app owns this deliberately small policy. A host-defined override
    # needs review rather than a partial robots grammar in this smoke test.
    directives = [
        (key.strip().lower(), value.strip())
        for line in body.decode("utf-8-sig").splitlines()
        for key, separator, value in [line.split("#", 1)[0].partition(":")]
        if separator
    ]
    expected = [("user-agent", "*"), ("allow", "/")]
    if origin:
        expected.append(("sitemap", f"{origin}/sitemap.xml"))
    assert directives == expected, ("Unexpected robots policy", directives)


def check_html(base, path, origin, preview, agent=CRAWLER):
    status, headers, body = get(base, path, agent)
    assert status == 200 and headers.get_content_type() == "text/html", (path, status)
    doc = Document(body.decode())
    generic = ",".join(doc.metadata.get("robots", [])).lower()
    if preview:
        assert re.search(r"\bnoindex\b", generic), (path, "Missing HTML noindex")
    else:
        for agent_name in (
            "robots",
            "googlebot",
            "bingbot",
            "oai-searchbot",
            "claude-searchbot",
            "perplexitybot",
        ):
            directives = ",".join(doc.metadata.get(agent_name, [])).lower()
            assert not re.search(r"\b(?:noindex|none)\b", directives), (
                path,
                agent_name,
            )
        for directives in headers.get_all("X-Robots-Tag", []):
            assert not re.search(r"\b(?:noindex|none)\b", directives, re.IGNORECASE), (
                path,
                directives,
            )

    clean_path = urlsplit(path).path
    expected = f"{origin}{clean_path}" if origin else None
    # HTTP and Next can serialize the origin root as either example.com or example.com/.
    found = [
        f"{value}/" if origin and value == origin else value for value in doc.canonicals
    ]
    assert found == ([expected] if expected else []), (path, doc.canonicals)
    for link in headers.get_all("Link", []):
        for target, parameters in re.findall(r"<([^>]+)>([^,]*)", link):
            if re.search(
                r'\brel\s*=\s*(?:"[^"]*\bcanonical\b[^"]*"|canonical\b)',
                parameters,
                re.IGNORECASE,
            ):
                resolved = urljoin(f"{base}{path}", target)
                if origin and resolved == origin:
                    resolved += "/"
                assert expected and resolved == expected, (path, target)
    return doc


def check(base, origin, preview):
    status, headers, robots = get(base, "/robots.txt")
    assert status == 200 and headers.get_content_type() == "text/plain"
    check_robots(robots, origin)
    status, headers, xml = get(base, "/sitemap.xml")
    if origin:
        assert status == 200 and headers.get_content_type() == "application/xml"
        ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
        sitemap = ElementTree.fromstring(xml)
        assert sitemap.tag == f"{ns}urlset"
        locs = [node.text for node in sitemap.findall(f"{ns}url/{ns}loc")]
        assert locs == sorted(f"{origin}{path}" for path in PRIORITY), locs
    else:
        assert status == 404, status

    titles = set()
    descriptions = set()
    links_by_path = {}
    for path, answer in PRIORITY.items():
        doc = check_html(base, path, origin, preview)
        assert answer in doc.visible_text, (path, "Missing script-free answer")
        title = "".join(doc.title_text).strip()
        assert title and title not in titles, (path, title)
        titles.add(title)
        description = doc.metadata.get("description", [])
        assert (
            len(description) == 1
            and description[0].strip()
            and description[0] not in descriptions
        ), (path, description)
        descriptions.add(description[0])
        links_by_path[path] = doc.links
        if origin:
            assert doc.metadata.get("og:url") == doc.canonicals, path
            if path == "/":
                assert any(
                    graph["@type"] == "WebSite" and graph["url"] == f"{origin}/"
                    for graph in doc.json_ld
                )
                (image_url,) = doc.metadata["og:image"]
                assert image_url.startswith(f"{origin}/"), image_url
                status, headers, _ = get(base, urlsplit(image_url).path)
                assert status == 200 and headers.get_content_type() == "image/png"
        if path in {"/", "/generate/catalog", "/docs/generator"}:
            assert {
                "/generate/github?dashboard=portfolio",
                "/generate/http/json?dashboard=metric",
            } <= doc.links, (path, "Missing dashboard starting points")
        if path == "/":
            linked_repositories = {
                json.loads(options).get("repo", {}).get("repo")
                for href in doc.links
                if (link := urlsplit(href)).path == "/generate/github/repo"
                for options in parse_qs(link.query).get("options", [])
            }
            assert "wyatt9000/profile-bits" in linked_repositories, (
                path,
                "Missing editable Profile Bits repo card",
            )
        if path == "/generate/catalog":
            assert {"/generate/github/stats", "/generate/showcase"} <= doc.links
        if path == "/generate/github/stats":
            assert {"/docs/playground", "/docs/quickstart"} <= doc.links

    reached = {"/"}
    pending = ["/"]
    while pending:
        for href in links_by_path[pending.pop()]:
            if href in links_by_path and href not in reached:
                reached.add(href)
                pending.append(href)
    assert reached == PRIORITY.keys(), (
        "Unreachable priority pages",
        PRIORITY.keys() - reached,
    )

    for path in (
        "/generate/catalog?utm_source=check",
        "/generate/github/stats?theme=dark&output_pair=true",
    ):
        for agent in (BROWSER, CRAWLER):
            check_html(base, path, origin, preview, agent)
    if preview:
        for path in ("/playground/github/stats?theme=light", "/generate/bits"):
            check_html(base, path, None, True)

    for path, target in {
        "/generate": "/generate/github",
        "/playground": "/playground/github",
    }.items():
        status, headers, _ = get(base, path)
        location = headers.get("Location", "")
        assert (
            status in {301, 302, 307, 308}
            and urljoin(f"{base}{path}", location) == f"{base}{target}"
        ), (path, status, location)

    for path in (
        "/docs/unknown-slug",
        "/generate/github/no-such-widget",
        "/generate/steam/stats",
    ):
        status, _, _ = get(base, path)
        assert status == 404, (path, status)

    status, headers, _ = get(base, "/api/preview")
    assert status == 405 and headers["Cache-Control"] == "no-store"
    assert headers["X-Robots-Tag"] == "noindex"
    status, _, body = get(base, "/api/search?query=map%20local%20json")
    assert status == 200, status
    assert any(
        result.get("url") == "/docs/generator#map-local-json"
        for result in json.loads(body)
    ), "Search does not reach the local JSON guide"
    status, headers, body = get(base, "/llms.txt")
    assert status == 200 and headers.get_content_type() == "text/plain"
    text = body.decode()
    assert "### `github`" in text and "- `stats`" in text
    guide_paths = set()
    for url in re.findall(r"\]\(([^()]+)\)", text):
        if origin:
            assert url.startswith(f"{origin}/"), url
        else:
            assert url.startswith("/"), url
        path = urlsplit(url).path
        assert path.startswith("/") and not path.startswith("//"), url
        assert get(base, path)[0] == 200, url
        guide_paths.add(path)
    assert GUIDE_LINKS <= guide_paths, (
        "Missing llms.txt links",
        GUIDE_LINKS - guide_paths,
    )

    print(
        f"Discovery contract passed: {len(PRIORITY)} priority URLs, resource headers, variants, and 404s."
    )


def https_host(value):
    url = urlsplit(value)
    host = url.hostname or ""
    if (
        url.scheme != "https"
        or url.netloc != host
        or value not in {f"https://{host}", f"https://{host}/"}
        or not re.fullmatch(r"(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*", host)
        or host.endswith((".example", ".test", ".invalid", ".local", ".localhost"))
    ):
        raise argparse.ArgumentTypeError(
            "Supply a verified HTTPS hostname without a path, port, or credentials"
        )
    return f"https://{host}"


def main():
    args = argparse.ArgumentParser(description=__doc__)
    mode = args.add_mutually_exclusive_group()
    mode.add_argument("--origin", help="The origin used to build this artifact")
    mode.add_argument(
        "--preview", action="store_true", help="Expect noindex on preview HTML"
    )
    args.add_argument(
        "--base",
        type=https_host,
        help="Probe this verified HTTPS host instead of starting Next locally",
    )
    options = args.parse_args()
    if options.base:
        if not options.preview and (options.origin or "").rstrip("/") != options.base:
            args.error(
                "A deployed production probe requires --origin matching --base, or use --preview"
            )
        check(options.base, None if options.preview else options.base, options.preview)
        return
    if not (DOCS / ".next" / "BUILD_ID").is_file():
        raise SystemExit("Build @profile-bits/docs before running this smoke test")

    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    base = f"http://127.0.0.1:{port}"
    next_bin = DOCS / "node_modules" / "next" / "dist" / "bin" / "next"
    with subprocess.Popen(
        [
            "node",
            str(next_bin),
            "start",
            "--hostname",
            "127.0.0.1",
            "--port",
            str(port),
        ],
        cwd=DOCS,
    ) as server:
        try:
            for _ in range(60):
                if server.poll() is not None:
                    raise SystemExit(f"Next process exited: {server.returncode}")
                try:
                    if get(base, "/")[0] == 200:
                        break
                except URLError:
                    pass
                time.sleep(0.25)
            else:
                raise SystemExit("Docs server did not become ready")
            check(base, options.origin, options.preview)
        finally:
            server.terminate()
            try:
                server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                server.kill()


if __name__ == "__main__":
    main()
