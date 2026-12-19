"""Qualify a running docs build on loopback or one explicit HTTPS origin."""

import argparse
import json
import re
from base64 import b64decode, b64encode
from functools import partial
from html.parser import HTMLParser
from http.client import HTTPConnection, HTTPException, HTTPSConnection
from pathlib import Path
from struct import unpack_from
from time import monotonic
from urllib.parse import parse_qs, urlsplit
from xml.etree import ElementTree

from playwright.sync_api import Error, expect, sync_playwright

GALLERY = {
    "Featured project": "/playground/github/repo",
    "Latest article": "/playground/rss/latest",
    "Contribution activity": "/playground/github/contributions",
    "Coding activity": "/playground/wakatime/coding",
}
VIEWPORTS = (320, 390, 768, 1280)
PROFILE_SAMPLE_LINK = "Edit this repo card"
PROFILE_SAMPLE_ART = "/showcase/profile-bits-repo.svg"
PROFILE_SAMPLE_SUBJECT = "wyatt9000/profile-bits"
BRANDING_ROUTES = (
    "/",
    "/docs/quickstart",
    "/generate/catalog",
    "/playground/github/demo",
)
FAVICON = "/favicon.ico"
BRAND_MARK = "/brand/profile-bits.svg"
TOUCH_ICON = "/apple-touch-icon.png"
SOCIAL_IMAGE = "/brand/social-preview.png"
CRAWLER = "Mozilla/5.0 (compatible; Bingbot/2.0)"
PUBLIC_HTTPS_ORIGIN = re.compile(r"https://(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*/?")


class BrandingHTML(HTMLParser):
    def __init__(self, body):
        super().__init__()
        self.in_head = False
        self.links = []
        self.metadata = {}
        self.feed(body.decode())
        self.close()

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == "head":
            self.in_head = True
        elif tag == "link":
            rel = (attrs.get("rel") or "").lower().split()
            self.links.append((self.in_head, rel, attrs))
        elif tag == "meta":
            for attr in ("property", "name"):
                if key := attrs.get(attr):
                    self.metadata.setdefault((attr, key.lower()), []).append(
                        (self.in_head, attrs.get("content") or "")
                    )

    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False


def get_branding_resource(base, path, *media_types):
    # Direct requests never follow redirects or contact the metadata origin.
    origin = urlsplit(base)
    connection = (
        HTTPSConnection(origin.netloc, timeout=20)
        if origin.scheme == "https"
        else HTTPConnection(origin.netloc, timeout=7)
    )
    try:
        connection.request("GET", path, headers={"User-Agent": CRAWLER})
        with connection.getresponse() as response:
            assert response.status == 200, (path, response.status)
            media_type = response.headers.get_content_type()
            assert media_type in media_types, (path, media_type, media_types)
            return response.read()
    except (HTTPException, OSError) as error:
        raise AssertionError(f"{path}: {error}") from error
    finally:
        connection.close()


def check_branding_head(base, path, origin, preview):
    # Next can stream metadata for browsers; crawlers need it in the initial head.
    doc = BrandingHTML(get_branding_resource(base, path, "text/html"))
    icons = {}
    for in_head, rel, attrs in doc.links:
        assert "manifest" not in rel, (path, "Unexpected web app manifest", attrs)
        for kind in ("icon", "apple-touch-icon"):
            if kind in rel:
                assert in_head, (path, "Icon declaration outside head", attrs)
                sizes = icons.setdefault((kind, attrs.get("href")), set())
                sizes.update((attrs.get("sizes") or "").lower().split())
    assert icons == {
        ("icon", FAVICON): {"16x16", "32x32"},
        ("icon", BRAND_MARK): {"any"},
        ("apple-touch-icon", TOUCH_ICON): {"180x180"},
    }, (path, "Unexpected icon declarations", icons)

    robots = doc.metadata.get(("name", "robots"), [])
    if preview:
        assert any(
            in_head and re.search(r"\bnoindex\b", content, re.IGNORECASE)
            for in_head, content in robots
        ), (path, "Missing head noindex", robots)
    else:
        assert not any(
            re.search(r"\b(?:noindex|none)\b", content, re.IGNORECASE)
            for _, content in robots
        ), (path, "Unexpected noindex", robots)

    if origin:
        image = f"{origin}{SOCIAL_IMAGE}"
        for attr, key, value in (
            ("property", "og:image", image),
            ("property", "og:image:width", "1200"),
            ("property", "og:image:height", "630"),
            ("name", "twitter:card", "summary_large_image"),
            ("name", "twitter:image", image),
        ):
            found = doc.metadata.get((attr, key), [])
            assert found == [(True, value)], (path, key, found, value)
    else:
        for (_, key), found in doc.metadata.items():
            assert key not in {
                "og:image",
                "og:image:url",
                "og:image:secure_url",
                "twitter:image",
                "twitter:image:src",
            }, (path, "Unexpected social image without a public origin", key, found)


def check_branding_assets(base):
    ico = get_branding_resource(
        base, FAVICON, "image/x-icon", "image/vnd.microsoft.icon"
    )
    directory_end = 6 + 2 * 16
    entries = range(6, directory_end, 16)
    assert len(ico) > directory_end and ico[:6] == b"\x00\x00\x01\x00\x02\x00", FAVICON
    assert {tuple(ico[i : i + 2]) for i in entries} == {(16, 16), (32, 32)}, FAVICON
    for entry in entries:
        size, offset = unpack_from("<II", ico, entry + 8)
        assert size and directory_end <= offset <= len(ico) - size, (FAVICON, entry)

    svg = get_branding_resource(base, BRAND_MARK, "image/svg+xml")
    try:
        mark = ElementTree.fromstring(svg)
    except ElementTree.ParseError as error:
        raise AssertionError(f"{BRAND_MARK}: {error}") from error
    assert mark.tag == "{http://www.w3.org/2000/svg}svg" and len(mark), BRAND_MARK

    for path, dimensions in ((TOUCH_ICON, (180, 180)), (SOCIAL_IMAGE, (1200, 630))):
        png = get_branding_resource(base, path, "image/png")
        assert len(png) >= 33 and png.startswith(
            b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
        ), path
        assert unpack_from(">II", png, 16) == dimensions, (path, dimensions)


def check_branding(page, base, origin, preview):
    for path in BRANDING_ROUTES:
        response = page.goto(f"{base}{path}", wait_until="load")
        assert response and response.ok and urlsplit(page.url).path == path, path
        # The handbook's desktop wordmark lives in the navigation sidebar.
        chrome = page.locator("header:visible, nav:visible, aside#nd-sidebar:visible")
        home = chrome.get_by_role("link", name="Profile Bits", exact=True)
        expect(home).to_have_count(1)
        expect(home).to_be_visible()
        expect(home).to_have_attribute("href", "/")
        mark = home.locator(f'img[src="{BRAND_MARK}"]')
        expect(mark).to_be_visible()
        expect(mark).to_have_attribute("alt", "")
        assert mark.evaluate("image => image.complete && image.naturalWidth > 0"), path
        home.focus()
        expect(home).to_be_focused()
        check_branding_head(base, path, origin, preview)
    check_branding_assets(base)


def check_reflow(page, width):
    geometry = page.evaluate("""() => {
      const actual = document.documentElement.scrollWidth;
      const offenders = [];
      if (actual > innerWidth) {
        for (const node of document.body.querySelectorAll('*')) {
          const right = node.getBoundingClientRect().right;
          if (right > innerWidth + 1) {
            const label = node.getAttribute('data-slot') || node.id || node.tagName;
            if (!offenders.some((entry) => entry[0] === label)) {
              offenders.push([label, Math.round(right)]);
            }
          }
        }
      }
      return {actual, offenders: offenders.slice(0, 12)};
    }""")
    if geometry["actual"] > width:
        raise AssertionError(f"{width}px viewport overflow: {geometry}")


def check_theme_picker(page):
    picker = page.get_by_role("combobox", name="Search themes")
    picker.focus()
    picker.press("ArrowDown")
    expect(picker).to_have_attribute("aria-expanded", "true")
    target = picker.get_attribute("aria-activedescendant")
    assert target, "theme picker selected no active option after ArrowDown"
    picker.press("Enter")
    expect(picker).to_have_attribute("aria-expanded", "false")
    expect(picker).to_be_focused()


def project_sample_link(page):
    link = page.get_by_role("link", name=PROFILE_SAMPLE_LINK, exact=True)
    expect(link).to_have_attribute("href", re.compile(r"^/generate/github/repo\?"))
    href = urlsplit(link.get_attribute("href"))
    assert href.path == "/generate/github/repo"
    (options,) = parse_qs(href.query)["options"]
    assert json.loads(options)["repo"] == {
        "repo": PROFILE_SAMPLE_SUBJECT,
        "avatar": False,
        "include": ["language", "license"],
    }
    return link


def check_playground_navigation(page, base, width):
    mobile = width < 640
    response = page.goto(f"{base}/", wait_until="load")
    assert response and response.ok
    header = page.locator("#nd-nav")
    if mobile:
        header.get_by_role("button", name="Toggle Menu").click()
    nav_entry = header.get_by_role("link", name="Playground", exact=True)
    expect(nav_entry).to_be_visible()
    expect(nav_entry).to_have_attribute("href", "/generate")
    expect(header.get_by_role("link", name="Generator", exact=True)).to_have_count(0)
    nav_docs = header.get_by_role("link", name="Docs", exact=True)
    for link in (nav_docs, nav_entry):
        icon = link.locator("svg")
        expect(icon).to_be_visible()
        expect(icon).to_have_attribute("aria-hidden", "true")
        expect(icon).to_have_attribute("focusable", "false")
    nav_entry.click()
    expect(page).to_have_url(f"{base}/generate/github")
    editor = page.locator('[data-slot="playground-shell"]')
    expect(editor).to_have_attribute("data-editor-mode", "image")
    expect(
        editor.get_by_role("heading", level=1, name="Playground · github")
    ).to_be_visible()

    page.goto(f"{base}/docs", wait_until="load")
    if mobile:
        page.get_by_role("button", name="Open Sidebar", exact=True).click()
    docs_playground = page.get_by_role("link", name="Playground", exact=True).and_(
        page.locator('a[href="/generate"]')
    )
    expect(docs_playground).to_be_visible()
    expect(docs_playground.locator('svg[aria-hidden="true"]')).to_be_visible()
    expect(page.get_by_role("link", name="Generator", exact=True)).to_have_count(0)
    guide = page.get_by_role("link", name="Repository setup", exact=True)
    expect(guide).to_have_attribute("href", "/docs/playground")
    guide.click()
    expect(page).to_have_url(f"{base}/docs/playground")
    expect(
        page.get_by_role("heading", name="Repository setup", level=1)
    ).to_be_visible()
    page.get_by_role("link", name="Open Repository setup", exact=True).click()
    expect(page).to_have_url(f"{base}/playground/github")
    expect(editor).to_have_attribute("data-editor-mode", "repository")
    expect(
        editor.get_by_role("heading", level=1, name="Playground · github")
    ).to_be_visible()
    expect(editor.get_by_role("region", name="Repository exports")).to_be_visible()
    expect(editor.locator('[data-slot="cross-link"]')).to_have_count(0)
    check_reflow(page, width)

    page.goto(f"{base}/", wait_until="load")
    expect(project_sample_link(page)).to_be_visible()
    gallery = page.get_by_role("region", name="Explore example cards")
    expect(gallery.get_by_role("link", name="Browse all widgets")).to_have_attribute(
        "href", "/generate/catalog"
    )
    tools = page.get_by_role("navigation", name="Explore Profile Bits")
    tools.get_by_role("link", name=re.compile(r"^Repository setup")).click()
    expect(page).to_have_url(f"{base}/playground/github")
    expect(editor).to_have_attribute("data-editor-mode", "repository")


def check_handbook(page, base, width):
    response = page.goto(f"{base}/", wait_until="load")
    assert response and response.ok
    expect(
        page.get_by_role("heading", name="Make a data card.")
    ).to_be_visible()
    expect(
        page.get_by_role("img", name=re.compile("Project snapshot .*profile-bits"))
    ).to_be_visible()
    expect(page.locator(".docs-portfolio img")).to_have_attribute(
        "src", re.compile(r"^/showcase/profile-bits-dashboard\.png(?:\?dpl=dpl_[A-Za-z0-9]+)?$")
    )
    expect(page.get_by_role("link", name="Try a sample dashboard", exact=True)).to_have_attribute(
        "href", "/generate/github?dashboard=portfolio"
    )
    check_reflow(page, width)
    page.get_by_role("link", name="Quick start", exact=True).click()
    expect(page.get_by_role("heading", level=1, name="Quick start")).to_be_visible()
    page.keyboard.press("ControlOrMeta+k")
    search = page.get_by_role("combobox", name="Search")
    expect(search).to_be_focused()
    search.fill("delivery modes")
    page.get_by_role("option", name="Delivery modes", exact=True).click()
    expect(page).to_have_url(re.compile(r"/docs/configuration#delivery-modes$"))
    expect(
        page.get_by_role("heading", level=1, name="Configuration and export")
    ).to_be_visible()
    expect(page.get_by_role("heading", level=2, name="Delivery modes")).to_be_visible()
    check_reflow(page, width)


def check_catalog(page, base, width):
    response = page.goto(f"{base}/generate/catalog", wait_until="load")
    assert response and response.ok
    catalog = page.get_by_role("navigation", name="Catalog", exact=True)
    search = catalog.get_by_role("searchbox", name="Filter packs and widgets")
    expect(catalog.get_by_role("link", name="demo github")).to_be_visible()
    search.fill("no-such-widget-xyz")
    expect(catalog.get_by_role("status")).to_contain_text("No packs or widgets match")
    search.fill("RSS / latest")
    expect(catalog.get_by_role("status")).to_have_text("1 result")
    result = catalog.get_by_role("link", name="latest rss")
    expect(result).to_have_attribute("href", "/generate/rss/latest")
    check_reflow(page, width)
    result.click()
    editor = page.locator('[data-slot="playground-shell"]')
    expect(editor).to_have_attribute("data-plugin", "rss")
    expect(
        editor.get_by_role("heading", name="Playground · latest", level=1)
    ).to_be_visible()
    expect(page.get_by_role("link", name="Playground guide")).to_have_attribute(
        "href", "/docs/generator"
    )
    with page.expect_response(
        lambda result: (
            urlsplit(result.url).path == "/api/preview"
            and result.request.method == "POST"
        )
    ) as pending_preview:
        page.get_by_role("button", name="Generate", exact=True).click()
    preview = pending_preview.value
    assert preview.ok, f"RSS preview returned {preview.status}"
    assert preview.json()["provenance"] == "fixture"
    with page.expect_download() as pending_download:
        page.get_by_role("link", name="Download latest.svg").click()
    download = pending_download.value
    assert download.suggested_filename == "latest.svg"
    card = ElementTree.fromstring(download.path().read_bytes())
    assert (card.get("width"), card.get("height")) == ("480", "160")
    check_reflow(page, width)


def check_showcase(page, base, width, theme):
    response = page.goto(f"{base}/generate/showcase", wait_until="load")
    assert response and response.ok
    gallery = page.get_by_role("region", name="Profile card showcase")
    expect(gallery.get_by_role("article")).to_have_count(len(GALLERY))
    for title, href in GALLERY.items():
        article = gallery.get_by_role("article").filter(
            has=page.get_by_role("heading", name=title)
        )
        expect(
            article.get_by_role("link", name=f"Customize {title.lower()}")
        ).to_have_attribute("href", href.replace("/playground/", "/generate/"))
        expect(
            article.get_by_role("link", name=f"Set up {title.lower()} in a repository")
        ).to_have_attribute(
            "href", href.replace("/playground/", "/generate/") + "?mode=repository"
        )
        summary = article.locator("p").inner_text()
        assert re.search(r"\d", summary), (
            f"{title} needs readable sample values or dates"
        )
        image = article.locator("picture img")
        expect(image).to_be_visible()
        sizes = image.evaluate("""image => ({
          width: image.naturalWidth, height: image.naturalHeight,
          polarity: image.currentSrc === image.src ? 'light' : 'dark',
        })""")
        assert sizes == {"width": 480, "height": 160, "polarity": theme}, (title, sizes)
    expect(gallery.get_by_role("link", name="All widgets")).to_have_attribute(
        "href", "/generate/catalog"
    )
    check_reflow(page, width)


def check_rss_source(page, base, width, evidence_dir):
    page.goto(f"{base}/generate/rss/feed?theme=light", wait_until="load")
    editor = page.locator('[data-slot="playground-shell"]')
    preview = editor.get_by_role("region", name="Preview", exact=True)
    generate = preview.get_by_role("button", name="Generate", exact=True)
    expect(generate).to_be_visible()
    expect(editor.get_by_role("textbox", name="User", exact=True)).to_have_count(0)
    generate.click()
    artwork = preview.get_by_role("img", name=re.compile("Feed articles: Atom Item"))
    expect(artwork).to_be_visible()
    expect(
        preview.get_by_role("status").filter(has_text="Sample data")
    ).to_be_visible()
    canvas = preview.locator('[data-slot="preview-pair"]')
    card_box, canvas_box = artwork.bounding_box(), canvas.bounding_box()
    assert card_box and canvas_box
    assert (
        abs(
            card_box["x"]
            + card_box["width"] / 2
            - canvas_box["x"]
            - canvas_box["width"] / 2
        )
        < 2
    )
    if width >= 1000:
        panel = editor.bounding_box()
        assert panel and panel["width"] < width

    # GitHub hosts are denied by existing preview policy, so this exercises
    # a real fixture fallback without any outbound request.
    url = "https://github.com/example.atom"
    editor.locator('input[name="feed.url"]').fill(url)
    expect(preview.get_by_role("link", name="Download feed.svg")).to_have_count(0)
    expect(
        preview.get_by_role("status").filter(has_text="Settings changed")
    ).to_be_visible()
    with page.expect_response(
        lambda response: (
            response.url == f"{base}/api/preview" and response.request.method == "POST"
        )
    ) as pending:
        generate.click()
    response = pending.value
    assert response.ok and response.json()["provenance"] == "fixture"
    assert response.request.post_data_json["options"]["feed"]["url"] == url
    expect(
        preview.get_by_role("status").filter(
            has_text="Showing sample articles instead."
        )
    ).to_be_visible()
    expect(preview.get_by_text("feed.svg · Sample data", exact=True)).to_be_visible()
    expect(preview.get_by_text("Live data", exact=False)).to_have_count(0)
    capture_state(page, evidence_dir, width, "rss-fallback")


def check_showcase_latest(page, base, width):
    preview_posts = []

    def block_preview(route):
        if route.request.method != "POST":
            route.fallback()
            return
        preview_posts.append(route.request.post_data)
        route.abort()

    # Repository inputs must not reach the server-side RSS provider.
    page.route(f"{base}/api/preview", block_preview)
    response = page.goto(f"{base}/generate/showcase", wait_until="load")
    assert response and response.ok
    latest = page.get_by_role("article").filter(
        has=page.get_by_role("heading", name="Latest article", exact=True)
    )
    latest.get_by_role(
        "link", name="Set up latest article in a repository", exact=True
    ).click()
    expect(page).to_have_url(f"{base}/generate/rss/latest?mode=repository")
    repository = page.get_by_role("complementary", name="Repository files")
    rail = repository.get_by_role("region", name="Repository exports")
    example = rail.get_by_role("button", name="Copy example", exact=True)
    expect(example).to_be_visible()
    field = repository.get_by_role("textbox", name="Latest article feed URL")
    expect(field).to_have_value("")
    feed_url = "https://example.org/news.xml"
    field.fill(feed_url)
    expect(rail.get_by_role("button", name="Copy", exact=True)).to_be_visible()
    expect(example).to_have_count(0)
    expect(
        repository.get_by_text("Output files: feed.svg, latest.svg.", exact=True)
    ).to_be_visible()

    pair = page.get_by_role("checkbox", name="Output pair", exact=True)
    pair.click()
    expect(pair).to_be_checked()
    expect(
        repository.get_by_text(
            "Output files: feed.svg, feed-dark.svg, latest.svg, latest-dark.svg.",
            exact=True,
        )
    ).to_be_visible()
    config_label = "Config (.github/profile-bits.yml)"
    rail.get_by_role("tab", name=config_label, exact=True).click()
    config = rail.get_by_role("tabpanel", name=config_label).locator("pre").inner_text()
    globals_yml, plugins_key, plugins_yml = config.partition("\nplugins:\n")
    assert "output_pair: true" in globals_yml.splitlines(), config
    assert plugins_key and plugins_yml.splitlines() == [
        "  rss:",
        "    widgets:",
        "      feed:",
        "        filename: feed",
        f'        url: "{feed_url}"',
        "        limit: 5",
        "        animate: false",
        f'      latest: {{ url: "{feed_url}" }}',
    ], config
    check_reflow(page, width)
    assert not preview_posts, preview_posts


def check_playground(page, base, width):
    page.add_init_script("""Object.defineProperty(navigator, 'clipboard', {value: {
      async writeText(value) { window.profileBitsCopied = value; }
    }});""")
    with page.expect_response(
        lambda result: (
            urlsplit(result.url).path == "/api/preview"
            and result.request.method == "POST"
        )
    ) as response_info:
        navigation = page.goto(f"{base}/playground/github/demo", wait_until="load")
        assert navigation and navigation.ok
    response = response_info.value
    assert response.ok, f"POST preview returned {response.status}"
    assert response.headers.get("cache-control") == "no-store"
    assert response.request.post_data_json["user"] == ""
    data = response.json()
    assert data["provenance"] == "fixture"
    assert [file["filename"] for file in data["files"]] == ["demo.svg"]
    stage = page.locator('[data-slot="preview-stage"]')
    expect(stage).to_have_attribute("aria-busy", "false")
    layout = stage.get_by_role("tab", name="Layout")
    layout.focus()
    layout.press("ArrowRight")
    expect(stage.get_by_role("tab", name="README")).to_have_attribute(
        "aria-selected", "true"
    )
    download_link = stage.get_by_role("link", name="Download demo.svg")
    with page.expect_download() as pending:
        download_link.click()
    download = pending.value
    assert download.suggested_filename == "demo.svg"
    assert b"<svg" in download.path().read_bytes()
    code = page.get_by_role("region", name="Repository exports")
    expected = code.locator("pre:visible").inner_text()
    code.get_by_role("button", name="Copy", exact=True).click()
    expect(code.get_by_role("button", name="Copied", exact=True)).to_be_visible()
    assert page.evaluate("window.profileBitsCopied") == expected
    workflow_tab = code.get_by_role("tab", name="Thin workflow YAML")
    config_tab = code.get_by_role("tab", name="Config (.github/profile-bits.yml)")
    readme_tab = code.get_by_role("tab", name="README markdown")
    workflow_tab.press("ArrowRight")
    expect(config_tab).to_be_focused()
    expect(config_tab).to_have_attribute("aria-selected", "true")
    config_tab.press("End")
    expect(readme_tab).to_be_focused()
    readme_tab.press("Home")
    expect(workflow_tab).to_have_attribute("aria-selected", "true")
    permalink = page.url
    page.get_by_text("Workflow settings", exact=True).click()
    page.get_by_label("Delivery").select_option("pull-request")
    page.get_by_label("Trigger").select_option("manual")
    page.get_by_label("Dry run").check()
    yaml = code.locator("pre:visible")
    expect(yaml).to_contain_text("output_action: pull-request")
    expect(yaml).to_contain_text("dry_run: true")
    expect(yaml).to_contain_text("workflow_dispatch:")
    expect(yaml).to_contain_text("contents: read")
    expect(yaml).not_to_contain_text("schedule:")
    expect(yaml).not_to_contain_text("pull-requests: write")
    assert page.url == permalink
    page.get_by_label("Dry run").uncheck()
    page.get_by_label("Delivery").select_option("gist")
    expect(yaml).to_contain_text("secrets.PROFILE_BITS_GIST_TOKEN")
    expect(yaml).to_contain_text("vars.PROFILE_BITS_GIST_ID")
    page.get_by_role("button", name="png", exact=True).click()
    expect(yaml).to_contain_text("output_action: none")
    expect(yaml).not_to_contain_text("PROFILE_BITS_GIST_TOKEN")
    expect(page.get_by_text(re.compile("Gist delivery requires SVG"))).to_be_visible()
    check_theme_picker(page)
    check_reflow(page, width)


def check_pinned_projects(page, base):
    navigation = page.goto(f"{base}/playground/github/top-repos", wait_until="load")
    assert navigation and navigation.ok
    picker = page.get_by_label("Project selection")
    expect(picker).to_have_value("stars")

    def pinned_preview(response):
        if (
            urlsplit(response.url).path != "/api/preview"
            or response.request.method != "POST"
        ):
            return False
        options = response.request.post_data_json.get("options", {})
        return options.get("top-repos", {}).get("source") == "pinned"

    picker.select_option("pinned")
    with page.expect_response(pinned_preview) as pending:
        page.get_by_role("button", name="Generate", exact=True).click()
    response = pending.value
    assert response.ok, f"POST pinned preview returned {response.status}"
    assert response.headers.get("cache-control") == "no-store"
    assert response.request.post_data_json["user"] == ""
    data = response.json()
    assert data["provenance"] == "fixture"
    assert [file["filename"] for file in data["files"]] == ["top-repos.svg"]
    code = page.get_by_role("region", name="Repository exports")
    code.get_by_role("tab", name="Config (.github/profile-bits.yml)").click()
    expect(code.locator("pre:visible")).to_contain_text("top-repos:")
    expect(code.locator("pre:visible")).to_contain_text("source: pinned")
    expect(page.get_by_role("link", name="Download top-repos.svg")).to_be_visible()
    page.reload(wait_until="load")
    expect(picker).to_have_value("pinned")


def check_stats_discovery(page, base, origin):
    path = "/generate/github/stats"
    url = f"{base}{path}?format=png&theme=light&output_pair=true"
    with page.expect_response(
        lambda result: (
            result.url == f"{base}/api/preview" and result.request.method == "POST"
        )
    ) as pending_preview:
        response = page.goto(url, wait_until="load")
    assert response and response.status == 200 and response.url == url
    expect(page.locator('link[rel="canonical"]')).to_have_attribute(
        "href", f"{origin.rstrip('/')}{path}"
    )
    preview = pending_preview.value
    assert preview.ok, f"Stats preview returned {preview.status}"
    assert preview.json()["provenance"] == "fixture"
    body = preview.request.post_data_json
    expected = {
        "scope": "widget",
        "plugin": "github",
        "widget": "stats",
        "format": "png",
        "theme": "light",
        "output_pair": True,
    }
    actual = {key: body.get(key) for key in expected}
    assert actual == expected and actual["output_pair"] is True, actual


def check_stats_retry(page, base):
    posts = []
    mime = "image/svg+xml"

    def stats_bytes(attempt):
        svg = (
            '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="160">'
            f'<text x="20" y="40">Stats fixture {attempt}</text></svg>'
        )
        return b64encode(svg.encode()).decode()

    def stats_preview(route):
        if route.request.method != "POST":
            route.fallback()
            return
        posts.append(route.request.post_data_json)
        attempt = len(posts)
        if attempt == 2:
            route.fulfill(status=503)
            return
        route.fulfill(
            json={
                "provenance": "fixture",
                "generatedAt": "2026-01-01T00:00:00.000Z",
                "files": [
                    {
                        "id": "stats",
                        "widget": "stats",
                        "filename": "stats.svg",
                        "mime": mime,
                        "bytesBase64": stats_bytes(attempt),
                        "source": "fixture",
                    }
                ],
            }
        )

    page.route(f"{base}/api/preview", stats_preview)
    response = page.goto(f"{base}/generate/github/stats?format=svg", wait_until="load")
    assert response and response.ok
    preview = page.get_by_role("region", name="Preview", exact=True)
    download = preview.get_by_role("link", name="Download stats.svg", exact=True)
    generate = page.get_by_role("button", name="Generate", exact=True)
    expect(
        preview.get_by_role("status").filter(has_text="Sample data")
    ).to_be_visible()
    expect(download).to_have_attribute("href", f"data:{mime};base64,{stats_bytes(1)}")

    generate.click()
    error = preview.get_by_role("alert")
    expect(error).to_have_text("Preview is busy. Try again shortly.")
    retry = page.get_by_role("button", name="Retry preview", exact=True)
    expect(retry).to_be_enabled()
    expect(download).to_have_count(0)

    retry.click()
    expect(download).to_have_attribute("href", f"data:{mime};base64,{stats_bytes(3)}")
    expect(error).to_have_count(0)
    assert len(posts) == 3 and posts[0] == posts[1] == posts[2], posts
    assert (posts[0]["plugin"], posts[0]["widget"], posts[0]["user"]) == (
        "github",
        "stats",
        "",
    ), posts


def check_editor_interaction(page, base, width):
    page.goto(f"{base}/playground/github/languages", wait_until="load")
    rail = page.get_by_role("region", name="Repository exports")
    expect(rail).to_be_visible()
    exclude = page.locator(
        '[data-slot="playground-shell"]:not([inert]) input[name="languages.exclude"]'
    )
    exclude.focus()
    expect(exclude).to_be_focused()
    exclude.press_sequentially("CSS, HTML")
    expect(exclude).to_have_value("CSS, HTML")
    config = rail.get_by_role("tab", name="Config (.github/profile-bits.yml)")
    config.click()
    expect(rail.locator("pre:visible")).to_contain_text("exclude: [CSS, HTML]")

    def is_preview(request):
        return request.url == f"{base}/api/preview" and request.method == "POST"

    with page.expect_request(is_preview) as pending:
        page.get_by_role("button", name="Generate", exact=True).click()
    assert pending.value.post_data_json["options"]["languages"]["exclude"] == [
        "CSS",
        "HTML",
    ]
    preview = page.get_by_role("region", name="Preview", exact=True)
    expect(preview.get_by_role("link", name="Download languages.svg")).to_be_visible()
    layout_tab = preview.get_by_role("tab", name="Layout", exact=True)
    layout_tab.focus()
    page.keyboard.press("ArrowRight")
    readme_tab = preview.get_by_role("tab", name="README", exact=True)
    expect(readme_tab).to_be_focused()
    expect(readme_tab).to_have_attribute("aria-selected", "true")
    page.keyboard.press("Tab")
    panel = preview.get_by_role("tabpanel", name="README", exact=True)
    expect(panel).to_be_focused()
    expect(
        panel.get_by_role("img", name=re.compile(r"^Languages: .+%"))
    ).to_be_visible()
    page.keyboard.press("Tab")
    languages = preview.get_by_role("link", name="Download languages.svg")
    expect(languages).to_be_focused()
    pair = page.get_by_role("checkbox", name="Output pair", exact=True)
    pair.click()
    expect(pair).to_be_checked()
    expect(languages).to_have_count(0)
    with page.expect_request(is_preview) as paired:
        page.get_by_role("button", name="Generate", exact=True).click()
    assert paired.value.post_data_json["output_pair"] is True
    expect(
        preview.get_by_role("link", name="Download languages-dark.svg")
    ).to_be_visible()
    check_reflow(page, width)

    page.emulate_media(reduced_motion="no-preference")
    requests = []
    page.on(
        "request",
        lambda request: requests.append(request) if is_preview(request) else None,
    )
    page.goto(f"{base}/generate/github/demo?format=gif", wait_until="load")
    download = preview.get_by_role("link", name="Download demo.gif")
    expect(download).to_be_visible()
    original = download.get_attribute("href")
    assert original and original.startswith("data:image/gif;base64,")
    stage = preview.locator('[data-slot="preview-stage"]')
    expect(stage.locator('img[src^="data:image/gif;base64,"]')).to_be_visible()
    stage.get_by_role("button", name="Pause preview", exact=True).press("Enter")
    resume = stage.get_by_role("button", name="Resume preview", exact=True)
    expect(resume).to_be_focused()
    expect(stage.locator('img[src^="data:image/png;base64,"]')).to_be_visible()
    expect(stage.locator('img[src^="data:image/gif;base64,"]')).to_have_count(0)
    expect(download).to_have_attribute("href", original)
    resume.press("Enter")
    expect(stage.locator('img[src^="data:image/gif;base64,"]')).to_be_visible()
    expect(download).to_have_attribute("href", original)
    assert len(requests) == 1, len(requests)
    check_reflow(page, width)


def capture_state(page, directory, width, state):
    check_reflow(page, width)
    if directory is not None:
        directory.mkdir(parents=True, exist_ok=True)
        prefix = directory / f"editor-{width}-{state}"
        page.screenshot(path=prefix.with_suffix(".png"), full_page=True)
        snapshot = page.locator('[data-slot="playground-shell"]').aria_snapshot()
        prefix.with_suffix(".aria.yml").write_text(snapshot + "\n", encoding="utf-8")


def check_shared_editor(page, base, width, evidence_dir):
    page.add_init_script("""Object.defineProperty(navigator, 'clipboard', {value: {
      async writeText() { throw new Error('Clipboard blocked by fixture'); }
    }});""")
    posts = []
    page.on(
        "request",
        lambda request: (
            posts.append(request.post_data_json)
            if request.method == "POST" and urlsplit(request.url).path == "/api/preview"
            else None
        ),
    )
    page.emulate_media(reduced_motion="reduce")
    with page.expect_response(
        lambda response: (
            response.url == f"{base}/api/preview" and response.request.method == "POST"
        )
    ) as pending_preview:
        response = page.goto(
            f"{base}/generate/github/demo?format=gif&output_pair=true",
            wait_until="load",
        )
    assert response and response.ok
    preview = pending_preview.value
    assert preview.ok and preview.headers["cache-control"] == "no-store"
    assert preview.headers["x-robots-tag"] == "noindex"
    gif_files = preview.json()["files"]
    editor = page.locator('[data-slot="playground-shell"]')
    expect(editor).to_have_attribute("data-editor-mode", "image")
    expect(editor.locator('[data-slot="preview-wasm"] img')).to_have_count(2)
    expect(editor.locator('[data-slot="preview-wasm"] img').first).to_have_attribute(
        "src", re.compile(r"^data:image/png;base64,")
    )
    assert len(gif_files) == 2
    for file in gif_files:
        name = file["filename"]
        with page.expect_download() as pending:
            editor.get_by_role("link", name=f"Download {name}", exact=True).click()
        download = pending.value
        assert download.suggested_filename == name
        data = download.path().read_bytes()
        assert data.startswith((b"GIF87a", b"GIF89a"))
        assert data == b64decode(file["bytesBase64"], validate=True)
    assert len(posts) == 1 and posts[0]["format"] == "gif", posts
    editor.get_by_role("link", name="Repository setup").click()
    rail = editor.get_by_role("region", name="Repository exports")
    expect(rail).to_be_visible()
    rail.get_by_role("tab", name="README markdown").click()
    embed = rail.get_by_role("tabpanel", name="README markdown").locator("pre")
    expect(embed).to_have_text(
        "<picture>\n"
        '  <source media="(prefers-color-scheme: dark)" srcset="./profile-bits/demo-dark.gif">\n'
        '  <img src="./profile-bits/demo.gif" alt="demo profile card" width="480">\n'
        "</picture>"
    )
    expect(rail.get_by_role("button", name="Copy", exact=True)).to_be_visible()
    editor.get_by_role("tab", name="README", exact=True).press("Enter")
    readme = editor.get_by_role("region", name="GitHub README constraints")
    expect(readme).to_be_visible()
    expect(readme.locator('img[src^="data:image/png;base64,"]')).to_have_count(2)
    expect(readme.locator('img[src^="data:image/gif;base64,"]')).to_have_count(0)
    captions = readme.get_by_role("figure").locator("figcaption")
    expect(captions).to_have_text(
        [re.compile(r"^demo\.gif · Light\b"), re.compile(r"^demo-dark\.gif · Dark\b")]
    )
    for caption in captions.all():
        expect(caption).not_to_contain_text("![")
    capture_state(page, evidence_dir, width, "repository-ready")
    editor.get_by_text("Workflow settings", exact=True).click()
    editor.get_by_role("checkbox", name="Dry run").check()
    page.go_back()
    expect(editor).to_have_attribute("data-editor-mode", "image")
    expect(editor.get_by_role("link", name="Download demo-dark.gif")).to_be_visible()
    assert len(posts) == 1, posts
    editor.get_by_role("button", name="Copy editor link").click()
    expect(
        editor.get_by_role("textbox", name=re.compile("Clipboard unavailable"))
    ).to_have_value(re.compile(rf"^{re.escape(base)}/generate/github/demo\?"))
    check_reflow(page, width)

    page.goto(f"{base}/generate/rss/feed?mode=repository", wait_until="load")
    expect(editor.get_by_text("Setup needs attention:")).to_be_visible()
    expect(editor.get_by_role("button", name="Copy example")).to_be_visible()
    editor.get_by_role("button", name="Generate", exact=True).click()
    expect(editor.get_by_role("link", name="Download feed.svg")).to_be_visible()
    capture_state(page, evidence_dir, width, "repository-missing-input")
    before_source = len(posts)
    editor.locator('input[name="feed.url"]').fill("https://example.org/feed.xml")
    expect(editor.get_by_role("button", name="Copy", exact=True)).to_be_visible()
    assert len(posts) == before_source, posts
    page.goto(f"{base}/generate/bits/Bar", wait_until="load")
    expect(page.locator('[data-slot="bit-stage"] img')).to_be_visible()
    assert sum(body["scope"] == "bit" for body in posts) == 1, posts
    expect(page.get_by_role("link", name="Repository setup")).to_have_count(0)

    # Exercise the consumer on a deterministic partial result without live data.
    def omit_dark_member(route):
        response = route.fetch(max_redirects=0)
        if not response.ok:
            route.fulfill(response=response)
            return
        payload = response.json()
        files = payload["files"]
        payload["files"] = [file for file in files if file["polarity"] != "dark"]
        payload["missing"] = [
            file["id"] for file in files if file["polarity"] == "dark"
        ]
        route.fulfill(response=response, json=payload)

    page.route(f"{base}/api/preview", omit_dark_member, times=1)
    page.goto(f"{base}/generate/github/demo?output_pair=true", wait_until="load")
    status = editor.get_by_text("Requested files unavailable: demo-dark.", exact=True)
    expect(status).to_be_visible()
    expect(status).to_have_attribute("role", "status")
    expect(editor.get_by_role("link", name="Download demo.svg")).to_be_visible()
    expect(editor.get_by_role("link", name="Download demo-dark.svg")).to_have_count(0)
    capture_state(page, evidence_dir, width, "partial-result")


def save_view(page, directory, name):
    if directory:
        directory.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=directory / f"{name}.png")
        (directory / f"{name}.aria.txt").write_text(
            page.locator("body").aria_snapshot() + "\n"
        )


def measure(page, name, width, start):
    heap = page.evaluate("performance.memory?.usedJSHeapSize ?? null")
    print(
        "timing",
        name,
        width,
        "ms",
        round((monotonic() - start) * 1000),
        "page JS heap bytes",
        heap,
    )


def download_bytes(page, control, filename):
    with page.expect_download() as pending:
        control.click()
    download = pending.value
    assert download.suggested_filename == filename
    return download.path().read_bytes()


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def artifact(page, name):
    return page.get_by_role("link", name="Download " + name, exact=True)


def check_first_image(page, base, width, directory):
    page.emulate_media(reduced_motion="reduce")
    assert page.goto(base + "/").ok
    check_reflow(page, width)
    save_view(page, directory, f"home-{width}")
    entry = project_sample_link(page)
    sample = page.get_by_role("img", name=re.compile("Project snapshot .*profile-bits"))
    expect(entry).to_be_in_viewport(ratio=1)
    expect(sample).to_be_in_viewport(ratio=1)
    expect(sample).to_have_attribute(
        "src", re.compile(rf"^{re.escape(PROFILE_SAMPLE_ART)}(?:\?dpl=dpl_[A-Za-z0-9]+)?$")
    )
    gallery = page.get_by_role("region", name="Explore example cards")
    for title, route, widget in (
        ("GitHub contributions", "/generate/github/contributions", "contributions"),
        ("Latest article", "/generate/rss/latest", "latest"),
        ("Coding activity", "/generate/wakatime/coding", "coding"),
    ):
        link = gallery.get_by_role("link", name=re.compile(f"^{title} "))
        expect(link).to_have_attribute("href", route)
        asset = re.escape(f"/showcase/readme-showcase-{widget}.png")
        expect(link.locator("img")).to_have_attribute(
            "src", re.compile(rf"^{asset}(?:\?dpl=dpl_[A-Za-z0-9]+)?$")
        )
    expect(
        gallery.get_by_role("link", name="See light and dark examples")
    ).to_have_attribute("href", "/generate/showcase")
    sample_description = sample.get_attribute("alt")
    posts = []
    page.on(
        "request",
        lambda r: posts.append(r) if urlsplit(r.url).path == "/api/preview" else None,
    )
    start = monotonic()
    with page.expect_response(
        lambda r: urlsplit(r.url).path == "/api/preview"
    ) as first_preview:
        entry.click()
    expect(page).to_have_url(re.compile(r"/generate/github/repo\?options="))
    expect(
        page.get_by_role("heading", level=1, name="GitHub repository card")
    ).to_be_visible()
    assert first_preview.value.ok
    initial = first_preview.value.json()
    assert initial["provenance"] == "fixture"
    assert [file["filename"] for file in initial["files"]] == ["repo.svg"]
    assert b64decode(initial["files"][0]["bytesBase64"], validate=True) == (
        get_branding_resource(base, PROFILE_SAMPLE_ART, "image/svg+xml")
    )
    image = page.locator('[data-slot="preview-card"] img')
    edit = button(page, "Edit image")
    expect(image).to_be_visible()
    expect(image).to_have_attribute("alt", sample_description)
    expect(artifact(page, "repo.svg")).to_be_visible()
    measure(page, "first-repository", width, start)
    preview = page.get_by_role("region", name="Preview", exact=True)
    label = preview.get_by_role("status").filter(has_text="Project snapshot")
    expect(label).to_have_count(1)
    for item in [image, edit, label, artifact(page, "repo.svg")]:
        bounds = item.bounding_box()
        assert bounds and bounds["y"] >= 0 and bounds["y"] + bounds["height"] <= 844, (
            bounds
        )
    assert page.evaluate("scrollY") == 0
    assert len(posts) == 1
    check_reflow(page, width)
    save_view(page, directory, f"first-{width}")
    print("geometry", width, image.bounding_box(), edit.bounding_box())
    for tabs in range(1, 65):
        page.keyboard.press("Tab")
        assert not page.locator("#image-settings :focus").count(), (
            "Advanced settings preceded the quick edit",
            width,
        )
        if edit.evaluate("el => el === document.activeElement"):
            break
    expect(edit).to_be_focused()
    expect(edit).to_be_in_viewport(ratio=1)
    print("keyboard tabs to Edit image", width, tabs)
    page.keyboard.press("Enter")
    filename = page.locator('input[name="repo.filename"]')
    expect(filename).to_be_focused()
    start = monotonic()
    with page.expect_response(
        lambda r: (
            urlsplit(r.url).path == "/api/preview"
            and r.request.post_data_json["options"].get("repo", {}).get("filename")
            == "profile"
        )
    ) as renamed:
        filename.fill("profile")
    assert renamed.value.ok
    expect(artifact(page, "profile.svg")).to_be_visible()
    measure(page, "one-card", width, start)
    with page.expect_response(
        lambda r: (
            urlsplit(r.url).path == "/api/preview"
            and r.request.post_data_json["theme"] == "light"
        )
    ) as changed:
        button(page, "Try light").click()
    result = changed.value.json()
    assert result["provenance"] == "fixture"
    expected = b64decode(result["files"][0]["bytesBase64"], validate=True)
    data = download_bytes(page, artifact(page, "profile.svg"), "profile.svg")
    assert data == expected and b"<desc>" in data and b"<title>" in data
    count = len(posts)
    page.get_by_role("link", name="Repository setup", exact=True).click()
    expect(page.get_by_role("region", name="Repository exports")).to_be_visible()
    files_link = page.get_by_role("link", name="Jump to repository files")
    expect(files_link).to_have_attribute("href", "#repository-files")
    files_link.press("Enter")
    expect(page.locator("#repository-files")).to_be_focused()
    expect(filename).to_have_value("profile")
    page.get_by_role("link", name="Image", exact=True).click()
    expect(artifact(page, "profile.svg")).to_be_visible()
    page.wait_for_timeout(320)
    assert len(posts) == count
    assert (
        download_bytes(page, artifact(page, "profile.svg"), "profile.svg") == expected
    )


BOARD = "/generate/github?dashboard=portfolio"


def upload_layout(page, content):
    page.locator('input[aria-label="Open layout file"]').set_input_files(
        {"name": "layout.json", "mimeType": "application/json", "buffer": content}
    )
    expect(page.get_by_text("Opened an independent copy", exact=False)).to_be_visible()


def save_layout(page):
    return download_bytes(page, button(page, "Save layout"), "profile-bits.layout.json")


def check_dashboard(page, base, width, directory):
    page.emulate_media(reduced_motion="reduce")
    posts = []
    page.on(
        "request",
        lambda r: posts.append(r) if urlsplit(r.url).path == "/api/preview" else None,
    )
    start = monotonic()
    assert page.goto(base + BOARD).ok
    expect(page.get_by_role("main")).to_have_count(1)
    image = page.locator('[data-slot="composite"]')
    expect(image).to_be_visible()
    expect(image).to_have_attribute("alt", re.compile("Hello-World"))
    measure(page, "portfolio", width, start)
    check_reflow(page, width)
    save_view(page, directory, f"portfolio-{width}")
    full_size = page.get_by_role("link", name=re.compile("^View full-size image"))
    expect(full_size).to_have_attribute("href", image.get_attribute("src"))
    emphasized = re.compile(r"\bprimary\b")
    expect(artifact(page, "portfolio.png")).to_have_class(emphasized)
    expect(artifact(page, "portfolio-dark.png")).not_to_have_class(emphasized)
    button(page, "Dark").click()
    expect(artifact(page, "portfolio-dark.png")).to_have_class(emphasized)
    button(page, "Light").click()
    details = page.get_by_text("Read card details", exact=True)
    details.press("Enter")
    visible_summaries = details.locator("..").get_by_role("listitem")
    expect(visible_summaries).to_have_count(4)
    expect(visible_summaries.first).to_contain_text("Hello-World")
    expect(visible_summaries.first).to_contain_text("Stars: 2.0k")
    expect(visible_summaries.nth(2)).to_contain_text("Downloads")
    details.press("Enter")
    if width <= 600:
        page.get_by_role("link", name="Go to selected card settings").press("Enter")
        expect(page.locator("#dashboard-card-settings")).to_be_focused()
        page.get_by_role("link", name="Back to the card list").press("Enter")
        expect(page.locator("#dashboard-card-list")).to_be_focused()
    for name in ["portfolio.png", "portfolio-dark.png", "hello.png", "hello-dark.png"]:
        file = download_bytes(page, artifact(page, name), name)
        assert file.startswith(b"\x89PNG")
        assert unpack_from(">II", file, 16) == (
            (968, 328) if name.startswith("portfolio") else (480, 160)
        )
        if directory and width == 1280:
            (directory / name).write_bytes(file)
        if name.startswith("portfolio"):
            sample = get_branding_resource(base, "/showcase/" + name, "image/png")
            assert sample == file, f"{name} differs from the example download"
    count = len(posts)
    handle = artifact(page, "portfolio.png").get_attribute("href")
    button(page, "Repository setup").click()
    expect(page.locator('[data-slot="dashboard"]')).to_have_attribute(
        "data-editor-mode", "repository"
    )
    files = page.get_by_role("link", name="Go to repository files")
    files.press("Enter")
    expect(page.locator("#dashboard-files")).to_be_focused()
    button(page, "Image").click()
    expect(page.locator('[data-slot="dashboard"]')).to_have_attribute(
        "data-editor-mode", "image"
    )
    expect(artifact(page, "portfolio.png")).to_have_attribute("href", handle)
    assert len(posts) == count
    button(page, "Edit spoon").click()
    unchanged = artifact(page, "spoon.png").get_attribute("href")
    button(page, "Edit hello").click()
    start = monotonic()
    page.get_by_label("Repository", exact=True).fill("octocat/pruner")
    expect(image).to_have_attribute("alt", re.compile("pruner"))
    measure(page, "change-one-of-four", width, start)
    button(page, "Edit spoon").click()
    expect(artifact(page, "spoon.png")).to_have_attribute("href", unchanged)
    one = page.locator('[data-card="hello"]')
    two = page.locator('[data-card="spoon"]')
    if width > 600:
        one.scroll_into_view_if_needed()
        a, b = one.bounding_box(), two.bounding_box()
        page.mouse.move(a["x"] + a["width"] / 2, a["y"] + a["height"] / 2)
        page.mouse.down()
        page.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2, steps=5)
        page.mouse.up()
    else:
        button(page, "Edit hello").tap()
        button(page, "Move right").tap()
    expect(one).to_have_attribute("aria-label", re.compile("column 3"))
    selected = button(page, "Edit hello")
    expect(selected).to_be_focused()
    one.press("ArrowLeft")
    expect(one).to_have_attribute("aria-label", re.compile("column 1"))
    expect(selected).to_be_focused()
    expect(selected).to_be_in_viewport(ratio=1)
    expect(selected).to_have_accessible_description("Column 1, row 1, size 2 by 1")
    button(page, "Move right").click()
    button(page, "Wider").press("Space")
    expect(page.get_by_text("3 × 1 grid units", exact=False)).to_be_visible()
    expect(selected).to_have_accessible_description("Column 2, row 1, size 3 by 1")
    expect(selected).to_be_focused()
    expect(selected).to_be_in_viewport(ratio=1)
    assert selected.evaluate(
        """el => {
            const r = el.getBoundingClientRect();
            return el.matches(':focus-visible') && el.contains(
                document.elementFromPoint(r.left + r.width/2, r.top + r.height/2));
        }"""
    ), "Focused card was obscured after keyboard resize"
    button(page, "Undo").press("Enter")
    expect(selected).to_be_focused()
    expect(selected).to_be_in_viewport(ratio=1)
    expect(selected).to_have_accessible_description("Column 3, row 1, size 2 by 1")
    button(page, "Read later").click()
    button(page, "Duplicate").click()
    expect(button(page, "Edit repo-1")).to_be_focused()
    page.get_by_label("Repository", exact=True).fill("fixture/mine")
    button(page, "Remove").click()
    expect(button(page, "Edit repo-1")).to_have_count(0)
    button(page, "Undo").click()
    expect(page.get_by_label("Repository", exact=True)).to_have_value("fixture/mine")
    button(page, "Remove").click()
    button(page, "Edit hello").click()
    expect(page.get_by_label("Repository", exact=True)).to_have_value("octocat/pruner")
    page.get_by_role("combobox", name="Shared theme", exact=True).select_option(
        "catppuccin-mocha"
    )
    button(page, "Edit downloads").click()
    page.get_by_label("Card theme").select_option("dark")
    expect(image).to_be_visible()
    kept = artifact(page, "downloads-dark.png").get_attribute("href")
    page.get_by_role("combobox", name="Shared theme", exact=True).select_option("light")
    expect(image).to_be_visible()
    expect(artifact(page, "downloads-dark.png")).to_have_attribute("href", kept)
    page.get_by_label("Card theme").select_option("")
    expect(image).to_be_visible()
    content = save_layout(page)
    doc = json.loads(content)
    cards = doc["dashboard"]["cards"]
    assert [c["id"] for c in cards] == ["spoon", "hello", "downloads", "builds"]
    assert (
        cards[1]["x"] == 2
        and cards[2]["source"] == cards[3]["source"]
        and "theme" not in cards[2]
    )
    before = download_bytes(page, artifact(page, "portfolio.png"), "portfolio.png")
    button(page, "Remove").click()
    upload_layout(page, content)
    expect(image).to_be_visible()
    assert json.loads(save_layout(page)) == doc
    assert (
        download_bytes(page, artifact(page, "portfolio.png"), "portfolio.png") == before
    )
    page.get_by_role("combobox", name="Format", exact=True).select_option("svg")
    svg = download_bytes(
        page, artifact(page, "portfolio-dark.svg"), "portfolio-dark.svg"
    )
    assert b"<desc>" in svg and b"pruner" in svg and b"<script" not in svg
    assert ElementTree.fromstring(svg).attrib["width"] == "968"
    if directory:
        (directory / f"portfolio-{width}.png").with_name(
            f"export-{width}.png"
        ).write_bytes(before)
        (directory / f"reopen-{width}.txt").write_bytes(content)
    button(page, "Repository setup").click()
    expect(page.get_by_text("Reconnect", exact=False).first).to_be_visible()
    for name in ["spoon", "hello", "downloads"]:
        button(page, "Edit " + name).click()
        page.get_by_role("combobox", name="Connection", exact=True).select_option(
            "remote"
        )
    page.get_by_label("Public HTTPS URL").fill(
        "https://metrics.example.org/portfolio.json"
    )
    cfg = download_bytes(
        page, button(page, "Download config"), "profile-bits.yml"
    ).decode()
    for text in [
        "octocat/pruner",
        "octocat/Spoon-Knife",
        "https://metrics.example.org/portfolio.json",
        "jmespath: builds",
        "output_pair: true",
        "format: svg",
    ]:
        assert text in cfg, text
    assert "bindings:" not in cfg
    if directory:
        (directory / f"setup-{width}.txt").write_text(cfg)
    check_reflow(page, width)
    assert page.goto(base + "/playground/github?dashboard=portfolio").ok
    expect(page.locator('[data-slot="dashboard"]')).to_have_attribute(
        "data-editor-mode", "repository"
    )
    button(page, "Image").click()
    expect(page.locator('[data-slot="dashboard"]')).to_have_attribute(
        "data-editor-mode", "image"
    )


def check_local_template(page, base, directory, isolate, observe_errors):
    marker = "privatecanary"
    captured = []
    requests = []
    page.add_init_script("""Object.defineProperty(navigator, "clipboard", {value:{
      async writeText(value){window.clipboardText=value}
    }});""")
    page.on(
        "request",
        lambda request: requests.append((request.url, request.post_data or "")),
    )
    page.on("console", lambda message: captured.append(message.text))
    page.on("pageerror", lambda error: captured.append(str(error)))
    assert page.goto(base + BOARD).ok
    image = page.locator('[data-slot="composite"]')
    expect(image).to_be_visible()
    button(page, "Edit downloads").click()
    connection = page.get_by_role("combobox", name="Connection", exact=True)
    with page.expect_event("worker"):
        connection.select_option("local")
    paste = page.get_by_role("textbox", name="Paste JSON", exact=True)
    expect(paste).to_be_visible()
    expect(page.get_by_text("Ready for offline import")).to_be_visible()
    expect(image).to_have_count(0)
    page.context.set_offline(True)
    start = len(requests)
    paste.fill('{"' + marker + '":')
    button(page, "Use JSON").click()
    expect(page.get_by_text("Invalid JSON near", exact=False)).to_be_visible()
    data = json.dumps(
        {
            "downloads": 0,
            "builds": False,
            marker: {
                "count": 42,
                "empty": None,
                "url": "https://" + marker + ".invalid/never",
            },
        }
    )
    paste.fill(data)
    button(page, "Use JSON").click()
    expect(page.get_by_text("Mapped value · 0", exact=True)).to_be_visible()
    expect(image).to_be_visible()
    first = download_bytes(page, artifact(page, "downloads.png"), "downloads.png")
    field = page.get_by_role("textbox", name="Field path", exact=True)
    field.fill("unknown")
    expect(page.get_by_text("Field not found", exact=False).first).to_be_visible()
    expect(artifact(page, "downloads.png")).to_have_count(0)
    expect(artifact(page, "portfolio.png")).to_have_count(0)
    page.get_by_role("combobox", name="Choose field").select_option(marker + ".empty")
    expect(page.get_by_text("Mapped value · null", exact=True)).to_be_visible()
    expect(image).to_be_visible()
    button(page, "Edit builds").click()
    expect(page.get_by_text("Mapped value · false", exact=True)).to_be_visible()
    button(page, "Edit downloads").click()
    field.fill("downloads")
    # A second file supersedes a larger read. The prior result must never win.
    chooser = page.locator('[data-slot="json-import"] input[type="file"]')
    for raw in [json.dumps({"downloads": 721, "builds": "z" * 400000}), data]:
        chooser.set_input_files(
            {
                "name": marker + ".json",
                "mimeType": "application/json",
                "buffer": raw.encode(),
            }
        )
    expect(page.get_by_text("Mapped value · 0", exact=True)).to_be_visible()
    expect(image).to_be_visible()
    assert (
        download_bytes(page, artifact(page, "downloads.png"), "downloads.png") == first
    )
    field.fill(marker + ".count")
    expect(page.get_by_text("Mapped value · 42", exact=True)).to_be_visible()
    expect(image).to_be_visible()
    page.get_by_label("Card filename", exact=True).fill(marker + "-name")
    page.get_by_label("Metric label", exact=True).fill(marker + "-label")
    expect(artifact(page, marker + "-name.png")).to_be_visible()
    raw = save_layout(page)
    assert marker + ".invalid" not in raw.decode() and marker + ".count" in raw.decode()
    assert not [url for url, _ in requests[start:] if "/api/" in url]
    page.context.set_offline(False)
    button(page, "Repository setup").click()
    expect(page.get_by_text("Reconnect metrics", exact=False).first).to_be_visible()
    expect(button(page, "Download config")).to_have_count(0)
    button(page, "Share template").click()
    template = page.get_by_label("Template JSON")
    redacted = template.input_value()
    assert marker not in redacted
    assert "Spoon-Knife" not in redacted
    button(page, "Copy template").click()
    page.wait_for_function("window.clipboardText !== undefined")
    assert page.evaluate("window.clipboardText") == redacted
    page.get_by_role("checkbox", name=re.compile("Include public.*Spoon-Knife")).check()
    shared = download_bytes(
        page, button(page, "Download template"), "profile-bits.template.json"
    )
    parsed = json.loads(shared)
    assert len(parsed["publicSources"]) == 1
    assert "octocat/Spoon-Knife" in shared.decode() and marker not in shared.decode()
    assert (
        parsed["layout"]["dashboard"]["cards"][2]["source"]
        == parsed["layout"]["dashboard"]["cards"][3]["source"]
    )
    # Reconnecting a formerly private mapping must not send its path.
    connection.select_option("remote")
    expect(page.get_by_label("JSON field", exact=True)).to_have_value("value")
    page.get_by_label("Public HTTPS URL").fill("https://metrics.example.org/" + marker)
    assert marker not in template.input_value()
    assert marker not in page.url
    storage = page.evaluate(
        "JSON.stringify([localStorage,sessionStorage,window.clipboardText])"
    )
    assert marker not in storage
    assert not any(marker in value for value in captured)
    assert not any(marker in url + body for url, body in requests)
    upload_layout(page, raw)
    button(page, "Edit downloads").click()
    expect(page.get_by_label("Paste JSON", exact=True)).to_be_visible()
    expect(page.get_by_label("Field path", exact=True)).to_have_count(0)
    expect(artifact(page, "portfolio.png")).to_have_count(0)
    # Reusing a detached source ID must never revive its private document.
    button(page, "Make source independent").click()
    expect(page.get_by_text("Ready for offline import")).to_be_visible()
    paste.fill(json.dumps({"value": marker + "-discarded"}))
    button(page, "Use JSON").click()
    field.fill("value")
    expect(page.get_by_text("Mapped value", exact=False).first).to_contain_text(
        marker + "-discarded"
    )
    page.get_by_role("combobox", name="Source", exact=True).select_option("metrics")
    expect(field).to_have_count(0)
    button(page, "Make source independent").click()
    expect(page.get_by_text("Ready for offline import")).to_be_visible()
    expect(field).to_have_count(0)
    expect(artifact(page, marker + "-name.png")).to_have_count(0)
    assert not any(marker in url + body for url, body in requests)
    assert not any(marker in value for value in captured)
    recipient = page.context.browser.new_context(
        viewport={"width": 390, "height": 844},
        accept_downloads=True,
        service_workers="block",
    )
    recipient.route("**/*", isolate)
    observe_errors(recipient)
    clean = recipient.new_page()
    posted = []
    clean.on(
        "request",
        lambda r: posted.append(r.post_data or "") if r.method == "POST" else None,
    )
    try:
        assert clean.goto(base + BOARD).ok
        expect(clean.locator('[data-slot="composite"]')).to_be_visible()
        upload_layout(clean, shared)
        expect(artifact(clean, "dashboard.png")).to_be_visible()
        expect(clean.get_by_label("Card filename", exact=True)).to_have_value("card-1")
        clean.get_by_label("Card filename", exact=True).fill("copy")
        expect(artifact(clean, "copy.png")).to_be_visible()
        assert all("https://" not in body and marker not in body for body in posted)
        assert marker not in clean.url
        assert (
            json.loads(save_layout(clean))["dashboard"]["cards"][0]["filename"]
            == "copy"
        )
        assert (
            json.loads(save_layout(page))["dashboard"]["cards"][2]["filename"]
            == marker + "-name"
        )
        check_reflow(clean, 390)
        save_view(clean, directory, "recipient-390")
        if directory:
            (directory / "shared-template.txt").write_bytes(shared)
        # Reconnect the recipient copy and keep the exact file consumed by
        # the offline Action and CLI smoke. No browser fetch is requested.
        button(clean, "Move right").click()
        clean.get_by_label("Composite filename").fill("portfolio")
        button(clean, "Repository setup").click()
        for index, name in enumerate(["hello", "spoon", "downloads", "builds"], 1):
            button(clean, f"Edit card-{index}").click()
            clean.get_by_label("Card filename", exact=True).fill(name)
            clean.get_by_role("combobox", name="Connection", exact=True).select_option(
                "remote"
            )
            if index == 1:
                clean.get_by_label("Repository", exact=True).fill("octocat/pruner")
            if index == 3:
                clean.get_by_label("Public HTTPS URL").fill(
                    "https://metrics.example.org/portfolio.json"
                )
        config = download_bytes(
            clean, button(clean, "Download config"), "profile-bits.yml"
        )
        if directory:
            (directory / "recipient-config.txt").write_bytes(config)
        assert (
            config
            == Path(__file__).with_name("smoke-dashboard-export.yml").read_bytes()
        )
        clean.get_by_label("README images").select_option("cards")
        markdown = download_bytes(
            clean, button(clean, "Download README"), "profile-bits.embed.md"
        ).decode()
        for stem in ["hello", "spoon", "downloads", "builds"]:
            for suffix in ["", "-dark"]:
                assert f"profile-bits/{stem}{suffix}.png" in markdown
        assert marker not in config.decode() + markdown
        if directory:
            (directory / "recipient-readme.txt").write_text(markdown)
    finally:
        recipient.close()


def smoke_origin(base, https_origin):
    if https_origin is not None:
        if not PUBLIC_HTTPS_ORIGIN.fullmatch(https_origin):
            raise ValueError(
                "--https-origin must name one HTTPS origin without a port, path, or credentials"
            )
        if base.rstrip("/") != https_origin.rstrip(
            "/"
        ) or not PUBLIC_HTTPS_ORIGIN.fullmatch(base):
            raise ValueError("base must match --https-origin")
    else:
        origin = urlsplit(base)
        if (
            origin.scheme != "http"
            or origin.hostname not in {"localhost", "127.0.0.1", "::1"}
            or origin.username is not None
            or origin.password is not None
            or origin.path not in {"", "/"}
            or origin.query
            or origin.fragment
        ):
            raise ValueError(
                "base must be an HTTP loopback origin unless --https-origin is set"
            )
    return urlsplit(base)


def observe_browser_errors(context, *, errors, isolated_urls, preview_url, case):
    def expected_console_failure(message):
        if not message.text.startswith("Failed to load resource:"):
            return False
        url = message.location["url"]
        if url in isolated_urls:
            return True
        if url != preview_url:
            return False
        # These cases deliberately fail one class of fixture request.
        return (
            case == "stats-retry"
            and "503" in message.text
            or case == "showcase-latest"
            and "ERR_FAILED" in message.text
        )

    def observe_page(page):
        def observe_console(message):
            if message.type == "error" and not expected_console_failure(message):
                errors.append("console error")

        page.on("console", observe_console)
        page.on("pageerror", lambda _: errors.append("page exception"))

    context.on("page", observe_page)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "base", help="running production docs in the server's PREVIEW_ALLOWED_ORIGINS"
    )
    parser.add_argument(
        "--https-origin", help="explicitly allow the exact deployed HTTPS origin"
    )
    parser.add_argument("--executable", help="path to an existing browser binary")
    parser.add_argument(
        "--browser", choices=("chromium", "firefox", "webkit"), default="chromium"
    )
    parser.add_argument(
        "--case",
        action="append",
        help="run the named scenario group only (e.g. branding)",
    )
    parser.add_argument(
        "--discovery-origin", help="expected canonical origin (enables stats-discovery)"
    )
    branding_mode = parser.add_mutually_exclusive_group()
    branding_mode.add_argument(
        "--origin", help="branding: HTTPS origin used for PROFILE_BITS_DOCS_ORIGIN"
    )
    branding_mode.add_argument(
        "--preview",
        action="store_true",
        help="branding: expect PROFILE_BITS_DOCS_NOINDEX=1",
    )
    parser.add_argument(
        "--artifact-dir", type=Path, help="save screenshots only for failed checks"
    )
    parser.add_argument(
        "--evidence-dir",
        type=Path,
        help="save shared editor screenshots and ARIA snapshots",
    )
    args = parser.parse_args()
    try:
        origin = smoke_origin(args.base, args.https_origin)
    except ValueError as error:
        parser.error(str(error))
    base = f"{origin.scheme}://{origin.netloc}"
    if args.origin is not None and not PUBLIC_HTTPS_ORIGIN.fullmatch(args.origin):
        parser.error(
            "--origin must be an HTTPS origin without a path, port, or credentials"
        )
    expected_origin = args.origin or args.discovery_origin
    branding_origin = (
        expected_origin.rstrip("/") if expected_origin and not args.preview else None
    )
    failures = []
    isolated_urls = set()

    def isolate(route):
        request = urlsplit(route.request.url)
        if request.scheme in {"data", "blob"} or (request.scheme, request.netloc) == (
            origin.scheme,
            origin.netloc,
        ):
            route.continue_()
        else:
            isolated_urls.add(route.request.url)
            route.abort()

    cases = [
        ("showcase", theme, width) for theme in ("light", "dark") for width in VIEWPORTS
    ]
    cases.extend(("playground", "light", width) for width in (320, 1280))
    cases.extend(("playground-navigation", "light", width) for width in (320, 1280))
    cases.append(("pinned-projects", "light", 1280))
    cases.extend((("handbook", "light", 390), ("handbook", "dark", 1280)))
    cases.append(("catalog", "light", 390))
    cases.append(("showcase-latest", "light", 390))
    cases.extend(("rss-source", "light", width) for width in (320, 1280))
    cases.append(("stats-retry", "light", 1280))
    cases.extend(("first-image", "light", width) for width in (320, 390, 1280))
    cases.extend(("dashboard", "light", width) for width in (320, 1280))
    cases.append(("local-template", "light", 1280))
    if args.discovery_origin:
        cases.append(("stats-discovery", "light", 390))
    cases.extend(("shared-editor", "dark", width) for width in (320, 1280))
    cases.extend(("editor-interaction", "light", width) for width in (320, 1280))
    cases.extend(
        ("branding", theme, width)
        for theme in ("light", "dark")
        for width in (390, 1280)
    )
    if args.case:
        groups = {route for route, _, _ in cases}
        unknown = set(args.case) - groups
        if unknown:
            parser.error(f"unknown scenario group: {', '.join(sorted(unknown))}")
        cases = [case for case in cases if case[0] in args.case]
    with sync_playwright() as playwright:
        browser = getattr(playwright, args.browser).launch(
            executable_path=args.executable
        )
        print("browser", args.browser, browser.version, "cases", len(cases))
        for route, theme, width in cases:
            isolated_urls.clear()
            browser_errors = []
            observe_errors = partial(
                observe_browser_errors,
                errors=browser_errors,
                isolated_urls=isolated_urls,
                preview_url=f"{base}/api/preview",
                case=route,
            )

            context = browser.new_context(
                viewport={
                    "width": width,
                    "height": 844
                    if route in ("first-image", "dashboard", "local-template")
                    else 960,
                },
                has_touch=width <= 390 and route == "dashboard",
                color_scheme=theme,
                accept_downloads=True,
                service_workers="block",
            )
            context.set_default_timeout(20_000 if args.https_origin else 7_000)
            context.route("**/*", isolate)
            observe_errors(context)
            page = context.new_page()
            name = f"{route}-{theme}-{width}"
            try:
                if route == "local-template":
                    directory = (
                        args.evidence_dir / args.browser if args.evidence_dir else None
                    )
                    check_local_template(page, base, directory, isolate, observe_errors)
                    print(
                        f"ok: {name} offline paste, file, repair, privacy and independent recipient"
                    )
                elif route in ("first-image", "dashboard"):
                    directory = (
                        args.evidence_dir / args.browser if args.evidence_dir else None
                    )
                    run = (
                        check_first_image if route == "first-image" else check_dashboard
                    )
                    run(page, base, width, directory)
                    print(f"ok: {name} geometry, editing and downloaded bytes")
                elif route == "branding":
                    check_branding(page, base, branding_origin, args.preview)
                    print(
                        f"ok: {name} navigation, icons, static assets and link previews"
                    )
                elif route == "showcase":
                    check_showcase(page, base, width, theme)
                    print(
                        f"ok: {name} accessible sections, image dimensions and reflow"
                    )
                elif route == "rss-source":
                    evidence_dir = (
                        args.evidence_dir / args.browser if args.evidence_dir else None
                    )
                    check_rss_source(page, base, width, evidence_dir)
                    print(
                        f"ok: {name} centered RSS canvas, source edit, and explicit fixture fallback"
                    )
                elif route == "showcase-latest":
                    check_showcase_latest(page, base, width)
                    print(
                        f"ok: {name} export readiness, exact RSS YAML and paired plan"
                    )
                elif route == "stats-retry":
                    check_stats_retry(page, base)
                    print(
                        f"ok: {name} failed retry removes and success restores download"
                    )
                elif route == "playground":
                    check_playground(page, base, width)
                    print(
                        f"ok: {name} keyboard, fixture POST, SVG download, clipboard and workflow settings"
                    )
                elif route == "pinned-projects":
                    check_pinned_projects(page, base)
                    print(
                        f"ok: {name} pinned fixture, YAML, matching filename and permalink reload"
                    )
                elif route == "stats-discovery":
                    check_stats_discovery(page, base, args.discovery_origin)
                    print(f"ok: {name} clean canonical and fixture preview state")
                elif route == "editor-interaction":
                    check_editor_interaction(page, base, width)
                    print(
                        f"ok: {name} typed list, keyboard inspection and local playback"
                    )
                elif route == "shared-editor":
                    evidence_dir = (
                        args.evidence_dir / args.browser if args.evidence_dir else None
                    )
                    check_shared_editor(page, base, width, evidence_dir)
                    print(
                        f"ok: {name} shared state, GIF bytes, paired README and isolated bit preview"
                    )
                elif route == "playground-navigation":
                    check_playground_navigation(page, base, width)
                    print(f"ok: {name} home menu, handbook navigation, and both modes")
                elif route == "handbook":
                    check_handbook(page, base, width)
                    print(
                        f"ok: {name} sample cards, keyboard search and article navigation"
                    )
                else:
                    check_catalog(page, base, width)
                    print(
                        f"ok: {name} filtering, pack navigation, fixture rendering and SVG download"
                    )
            except (AssertionError, Error) as error:
                failures.append(f"{name}: {error}")
                capture_failure(page, args.artifact_dir, name)
            finally:
                if browser_errors:
                    failures.append(
                        f"{name}: unexpected browser errors: {', '.join(browser_errors)}"
                    )
                context.close()
        browser.close()
    if failures:
        raise SystemExit("\n".join(failures))


def capture_failure(page, artifact_dir, name):
    if artifact_dir is not None:
        artifact_dir.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=artifact_dir / f"{name}.png", full_page=True)


if __name__ == "__main__":
    main()
