"""Offline regressions for the docs discovery smoke checks."""

import argparse
import importlib.util
import sys
import unittest
from contextlib import redirect_stderr
from email.message import Message
from io import StringIO
from pathlib import Path
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location(
    "smoke_docs_discovery", Path(__file__).with_name("smoke-docs-discovery.py")
)
discovery = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(discovery)

ORIGIN = "https://docs.example.com"
DOCS_CANONICAL = f'<link rel="canonical" href="{ORIGIN}/docs">'


class DocsDiscoveryTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(
            patch.object(
                discovery.OPENER,
                "open",
                side_effect=RuntimeError("Network access is disabled in these tests"),
            )
        )
        self.get = self.enterContext(patch.object(discovery, "get", autospec=True))

    def serve_html(self, head, *, fields=()):
        headers = Message()
        headers["Content-Type"] = "text/html; charset=utf-8"
        for name, value in fields:
            headers[name] = value
        body = f"<html><head>{head}</head><body>Docs</body></html>"
        self.get.return_value = (200, headers, body.encode())

    def test_robots_rejects_rules_that_block_an_allowed_site(self):
        allow = "User-Agent: *\nAllow: /\n"
        sitemap = f"Sitemap: {ORIGIN}/sitemap.xml\n"
        discovery.check_robots((allow + sitemap).encode(), ORIGIN)

        for block in (
            "Disallow: /generate/\n",
            "\nUser-Agent: Googlebot\nDisallow: /\n",
        ):
            with (
                self.subTest(block=block),
                self.assertRaisesRegex(AssertionError, "Unexpected robots policy"),
            ):
                discovery.check_robots((allow + block + sitemap).encode(), ORIGIN)

    def test_production_rejects_bot_specific_meta_exclusions(self):
        path = "/docs?utm_source=check"
        public_meta = '<meta name="robots" content="index, follow">'
        self.serve_html(DOCS_CANONICAL + public_meta)
        discovery.check_html(ORIGIN, path, ORIGIN, preview=False)

        for bot, directives in (("googlebot", "NOINDEX, follow"), ("bingbot", "none")):
            with self.subTest(bot=bot):
                self.serve_html(
                    f'{DOCS_CANONICAL}{public_meta}<meta name="{bot}" content="{directives}">'
                )
                with self.assertRaisesRegex(AssertionError, bot):
                    discovery.check_html(ORIGIN, path, ORIGIN, preview=False)

    def test_production_rejects_conflicting_http_canonical(self):
        self.serve_html(DOCS_CANONICAL, fields=(("Link", '</docs>; rel="canonical"'),))
        discovery.check_html(ORIGIN, "/docs", ORIGIN, preview=False)

        conflict = '</docs/quickstart>; rel="canonical"'
        self.serve_html(DOCS_CANONICAL, fields=(("Link", conflict),))
        with self.assertRaisesRegex(AssertionError, "/docs/quickstart"):
            discovery.check_html(ORIGIN, "/docs", ORIGIN, preview=False)

    def test_preview_requires_generic_html_noindex_even_with_header(self):
        path = "/playground/github/stats?theme=light"
        fields = (("X-Robots-Tag", "noindex"),)
        self.serve_html('<meta name="robots" content="noindex">', fields=fields)
        discovery.check_html(ORIGIN, path, None, preview=True)

        for head in ("", '<meta name="googlebot" content="noindex">'):
            with self.subTest(head=head):
                self.serve_html(head, fields=fields)
                with self.assertRaisesRegex(AssertionError, "Missing HTML noindex"):
                    discovery.check_html(ORIGIN, path, None, preview=True)

    def test_deployed_base_requires_a_bare_https_hostname(self):
        self.assertEqual(discovery.https_host(f"{ORIGIN}/"), ORIGIN)
        for value in (
            "http://docs.example.com",
            "https://127.0.0.1",
            "https://profile-bits.example",
            "https://user@docs.example.com",
            f"{ORIGIN}:443",
            f"{ORIGIN}/docs",
            f"{ORIGIN}?preview=1",
            f"{ORIGIN}#docs",
        ):
            with (
                self.subTest(value=value),
                self.assertRaises(argparse.ArgumentTypeError),
            ):
                discovery.https_host(value)

    def test_deployed_probe_does_not_start_a_local_server(self):
        for flags, expected_origin, preview in (
            (["--origin", ORIGIN], ORIGIN, False),
            (["--preview"], None, True),
        ):
            argv = ["smoke-docs-discovery.py", "--base", ORIGIN, *flags]
            with (
                self.subTest(preview=preview),
                patch.object(sys, "argv", argv),
                patch.object(discovery, "check", autospec=True) as check,
                patch.object(discovery.subprocess, "Popen", autospec=True) as popen,
            ):
                discovery.main()
                check.assert_called_once_with(ORIGIN, expected_origin, preview)
                popen.assert_not_called()

    def test_deployed_probe_rejects_a_mismatched_production_origin_before_get(self):
        argv = [
            "smoke-docs-discovery.py",
            "--base",
            ORIGIN,
            "--origin",
            "https://other.example.com",
        ]
        with (
            patch.object(sys, "argv", argv),
            redirect_stderr(StringIO()) as stderr,
            self.assertRaises(SystemExit) as error,
        ):
            discovery.main()
        self.assertEqual(error.exception.code, 2)
        self.assertIn("requires --origin matching --base", stderr.getvalue())
        self.get.assert_not_called()


if __name__ == "__main__":
    unittest.main()
