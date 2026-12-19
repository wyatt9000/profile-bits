"""Exercise the actual editor worker in Chromium using only local assets."""

import argparse
import json
import subprocess
from base64 import b64decode, b64encode
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
RENDERER = ROOT / "packages/renderer"
ORIGIN = "http://127.0.0.1"

# Resolve the checkout's pinned tsx dependency rather than invoking a downloader.
BUNDLE = """
const { createRequire } = require("node:module");
const { realpathSync } = require("node:fs");
const { buildSync } = createRequire(realpathSync("packages/cli/node_modules/tsx/package.json"))("esbuild");
const result = buildSync({
  stdin: { contents: process.argv[1], resolveDir: process.cwd() },
  bundle: true, format: "esm", platform: "browser", write: false,
});
process.stdout.write(result.outputFiles[0].contents);
"""


def bundle(source):
    return subprocess.check_output(["node", "-e", BUNDLE, source], cwd=ROOT)


def resources():
    wasm = RENDERER / "node_modules/@takumi-rs/wasm/pkg/takumi_wasm_bg.wasm"
    return {
        "/": ("text/html", b"<!doctype html><title>Offline render</title>"),
        "/app/main.js": (
            "text/javascript",
            bundle("""
              export {createLocalRenderer} from "./apps/docs/src/editor/local-render.ts";
              export {compositeNode} from "./packages/renderer/src/composite.ts";
              export {jsonTemplate} from "./packages/plugins/src/http/widgets/json/template.ts";
              export {searchJson} from "./packages/plugins/src/http/widgets/json/jmes.ts";
            """),
        ),
        "/app/local-render.worker.ts": (
            "text/javascript",
            bundle('import "./apps/docs/src/editor/local-render.worker.ts";'),
        ),
        "/pkg/takumi_wasm_bg.wasm": ("application/wasm", wasm.read_bytes()),
        **{
            f"/fonts/{path.name}": ("font/woff2", path.read_bytes())
            for path in (RENDERER / "fonts").glob("Geist-*.woff2")
        },
    }


START = """async () => {
  const app = window.app = await import('/app/main.js');
  const start = performance.now();
  const editor = window.editor = app.createLocalRenderer();
  await editor.ready();
  return {startupMs: Math.round(performance.now() - start), initialWasm: editor.memoryBytes};
}"""

RENDER = """async (samples) => {
  const started = performance.now();
  const encode = bytes => new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.readAsDataURL(new Blob([bytes]));
  });
  const pixels = async bytes => {
    const img = await createImageBitmap(new Blob([bytes], {type: 'image/png'}));
    const context = new OffscreenCanvas(img.width,img.height).getContext('2d');
    context.drawImage(img, 0, 0);
    img.close();
    return context;
  };
  const doc = {metrics: {downloads: 0, healthy: false}, private: 'PRIVATE_MARKER'};
  const metric = (key, format='png') => ({
    node: app.jsonTemplate({value:app.searchJson(doc, 'metrics.' + key), label:key, empty:false}),
    format
  });
  const canceled = new AbortController();
  const stale = Promise.allSettled(['downloads','healthy'].map(key =>
    editor.render(metric(key), canceled.signal)));
  canceled.abort();
  const batch = await Promise.all(Array.from({length:10}, (_, i) =>
    editor.render(metric(i % 2 ? 'healthy' : 'downloads', i < 2 ? 'svg' : 'png'))));
  const [svg, flag, png] = batch;
  const first = await pixels(png);
  const [project, article] = samples.map(b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0)));
  const cards = [project, article, png, flag].map((bytes, i) => ({
    bytes, x: (i % 2) * 488, y: i < 2 ? 0 : 168,
    width:480, height:160, description:['Repository','Article','Downloads','Status'][i]
  }));
  const size = {width:968,height:328};
  const node = app.compositeNode({...size, background:'#264153', cards});
  const dashboard = await editor.render({node, ...size, format:'png'});
  const combined = await pixels(dashboard);
  const initialMs = performance.now() - started;
  const update = performance.now();
  doc.metrics.downloads = 142;
  const revised = await editor.render(metric('downloads'));
  const updateMs = performance.now() - update;
  const updated = await pixels(revised);
  const rgba = (ctx, x, y, w, h) => ctx.getImageData(x,y,w,h).data;
  const diff = (a,b) => a.reduce((n,v,i) => n + (v !== b[i] ? 1 : 0), 0);
  const inside = (ctx,x=0,y=0) => rgba(ctx,x+8,y+8,464,144);
  const preserved = await Promise.all([project, article, png].map(async (bytes,i) => {
    const actual = inside(combined,cards[i].x,cards[i].y);
    return diff(actual,inside(await pixels(bytes))) === 0;
  }));
  const blocked = await editor.render({
    node: {type:'image',src:'https://example.invalid/PRIVATE_MARKER'}, format:'png'
  }).then(() => false, (e) => !e.message.includes('PRIVATE_MARKER'));
  const retry = await editor.render(metric('downloads'));
  const result = {
    online:navigator.onLine,
    canceled:(await stale).map(r => r.reason?.name),
    count:batch.length, sizes:[first.canvas.width,first.canvas.height,
      combined.canvas.width,combined.canvas.height],
    initialMs: Math.round(initialMs), updateMs: Math.round(updateMs),
    allocatedWasm:editor.memoryBytes,
    gap:Array.from(rgba(combined,484,164,1,1)), preserved, blocked,
    changedChannels:diff(inside(first),inside(updated)),
    svgCardColors:new Set(inside(combined,488,168)).size,
    repeated:revised.length === retry.length && diff(revised,retry) === 0,
    dashboard:await encode(dashboard), metric:await encode(png), svg:await encode(svg)
  };
  editor.dispose();
  return result;
}"""


def check(browser, destination):
    sources = resources()
    context = browser.new_context(service_workers="block")
    requests = []
    console = []

    def serve(route):
        url = route.request.url
        requests.append(url)
        asset = sources.get(url.removeprefix(ORIGIN))
        if not asset or route.request.method != "GET":
            route.abort()
            return
        mime, body = asset
        route.fulfill(content_type=mime, body=body)

    context.route("**/*", serve)
    page = context.new_page()
    page.on("console", lambda message: console.append(message.text))
    page.goto(f"{ORIGIN}/")
    wasm = "/pkg/takumi_wasm_bg.wasm"
    valid = sources[wasm]
    sources[wasm] = ("application/wasm", b"invalid")
    failure = page.evaluate(
        f"async () => await ({START})().then(() => '', e => e.message)"
    )
    assert "Local renderer unavailable" in failure
    sources[wasm] = valid
    requests.clear()
    metrics = page.evaluate(START)
    assert sum(url.endswith(".woff2") for url in requests) == 6
    assert requests.count(ORIGIN + wasm) == 1
    context.set_offline(True)
    requests.clear()
    samples = [
        b64encode(
            (
                ROOT / f"apps/docs/public/showcase/readme-showcase-{card}.png"
            ).read_bytes()
        ).decode()
        for card in ("repo", "latest")
    ]
    data = page.evaluate(RENDER, samples)
    assert not data["online"] and not requests
    assert "PRIVATE_MARKER" not in "".join(console)
    assert data["canceled"] == ["AbortError", "AbortError"]
    assert data["sizes"] == [480, 160, 968, 328] and data["count"] == 10
    assert data["gap"] == [38, 65, 83, 255] and all(data["preserved"])
    assert data["blocked"] and data["repeated"]
    assert data["changedChannels"] > 100 and data["svgCardColors"] > 20
    files = {
        "portfolio.png": b64decode(data.pop("dashboard")),
        "metric.png": b64decode(data.pop("metric")),
        "metric.svg": b64decode(data.pop("svg")),
    }
    assert (
        b"<path" in files["metric.svg"]
        and "<desc>downloads · 0</desc>" in files["metric.svg"].decode()
    )
    if destination:
        destination.mkdir(exist_ok=True, parents=True)
        for filename, data_bytes in files.items():
            (destination / filename).write_bytes(data_bytes)
    context.close()
    print(
        json.dumps(
            {
                "chromium": browser.version,
                "brokenWorker": failure,
                "offlineRequests": len(requests),
                **metrics,
                **data,
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--executable", help="installed Chromium executable")
    parser.add_argument(
        "--output", type=Path, help="optional fixture evidence directory"
    )
    args = parser.parse_args()
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch(executable_path=args.executable)
        check(chromium, args.output)
        chromium.close()
