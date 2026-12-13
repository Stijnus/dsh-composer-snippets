#!/usr/bin/env python3
"""dsh-composer-snippets · README demo — deterministic frame renderer.

Serves docs/demo-stage over a local HTTP server and drives window.seek(t) in
headless Chromium, capturing 1920x1080 PNGs.

Examples
--------
Render review stills:

    python3 docs/demo-stage/render.py --times 1.6,4.9,7.3,11.5,13.6,17.3,20.2,24.9,30.2,33.4 \
        --out /tmp/dscs-stills

Render the whole film at 30 fps (frame N is at t = N/30):

    python3 docs/demo-stage/render.py --frames --fps 30 --out /tmp/dscs-frames

Encode with any ffmpeg that has libx264:

    ffmpeg -framerate 30 -i /tmp/dscs-frames/frame_%05d.png \
        -c:v libx264 -pix_fmt yuv420p -crf 16 docs/demo.mp4

Build the 8-second README trailer GIF from a rendered frame sequence:

    python3 docs/demo-stage/render.py --gif-from-frames /tmp/dscs-frames \
        --gif-frames 75 --gif-width 960 --gif-colors 256 --gif-start 1.7 \
        --gif-out docs/demo-hero.gif

Determinism check (same t, different seek order -> identical SHA-256):

    python3 docs/demo-stage/render.py --times 4.9 --check
"""

from __future__ import annotations

import argparse
import hashlib
import shutil
import sys
import tempfile
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
STAGE_DEFAULT = Path("/tmp/dscs-frames")


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):  # noqa: D102, A003
        pass


def serve(directory: Path) -> tuple[ThreadingHTTPServer, int]:
    handler = partial(QuietHandler, directory=str(directory))
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, port


def staging() -> Path:
    tmp = Path(tempfile.mkdtemp(prefix="dscs-stage-"))
    for name in ("index.html", "stage.css", "app.css", "page.css", "defaults.js", "timeline.js", "app.js", "stage.js"):
        shutil.copy2(HERE / name, tmp / name)
    return tmp


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    h.update(path.read_bytes())
    return h.hexdigest()


def parse_times(raw: str) -> list[float]:
    return [float(chunk) for chunk in raw.split(",") if chunk.strip()]


def gif_from_frames(
    frames_dir: Path,
    count: int,
    out: Path,
    width: int,
    colors: int,
    start_seconds: float,
    fps: float,
) -> None:
    try:
        from PIL import Image  # type: ignore
    except Exception:
        print("Pillow is required for --gif-from-frames", file=sys.stderr)
        raise SystemExit(2)

    files = sorted(frames_dir.glob("frame_*.png"))
    if not files:
        print(f"no frames in {frames_dir}", file=sys.stderr)
        raise SystemExit(2)
    skip = max(0, int(round(start_seconds * fps)))
    pool = files[skip:] or files
    total = len(pool)
    # sample the remaining film evenly; trailer frame i shows film time
    # (start_seconds + i * (duration - start_seconds) / count)
    picks = [pool[min(total - 1, int(i * total / count))] for i in range(count)]
    height = round(width * 9 / 16)
    rgb = []
    for f in picks:
        rgb.append(Image.open(f).convert("RGB").resize((width, height), Image.LANCZOS))

    # One shared palette for the whole trailer. Per-frame palettes are what
    # make a UI GIF huge: every frame gets its own color table and the encoder
    # can no longer delta-compress the unchanged paper.
    #
    # Half of the palette is spent on the paper gradient (taken from the title
    # card, where the gradient fills the frame) so the backdrop does not band;
    # the other half is spent on the UI (taken from a montage of later frames).
    paper_colors = max(16, colors // 2)
    ui_colors = max(16, colors - paper_colors)
    paper = rgb[0].quantize(
        colors=paper_colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE
    )
    montage = Image.new("RGB", (width * 4, height * 3))
    step = max(1, count // 12)
    for i, idx in enumerate(range(min(8, count - 1), count, step)[:12]):
        montage.paste(rgb[idx], ((i % 4) * width, (i // 4) * height))
    ui = montage.quantize(
        colors=ui_colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE
    )
    master = Image.new("P", (1, 1))
    master.putpalette(paper.getpalette()[: paper_colors * 3] + ui.getpalette()[: ui_colors * 3])

    # No dither either: the film has a static paper grain, and dithering it
    # would turn every frame into noise that GIF cannot delta-compress.
    imgs = [im.quantize(palette=master, dither=Image.Dither.NONE) for im in rgb]
    out.parent.mkdir(parents=True, exist_ok=True)
    imgs[0].save(
        out,
        save_all=True,
        append_images=imgs[1:],
        duration=100,
        loop=0,
        optimize=True,
    )
    print(f"gif  {out}  {out.stat().st_size // 1024} KB  {count} frames @ 10 fps")


def main() -> int:
    ap = argparse.ArgumentParser(description="Render the dsh-composer-snippets demo stage.")
    ap.add_argument("--times", help="comma-separated still times, e.g. 1.6,4.9,7.3")
    ap.add_argument("--frames", action="store_true", help="render the full frame sequence")
    ap.add_argument("--fps", type=float, default=30)
    ap.add_argument("--start", type=float, default=0.0)
    ap.add_argument("--end", type=float, default=None)
    ap.add_argument("--out", type=Path, default=STAGE_DEFAULT)
    ap.add_argument("--timeout", type=float, default=120.0)
    ap.add_argument("--check", action="store_true", help="verify the renderer is deterministic")
    ap.add_argument("--keep-staging", action="store_true")
    ap.add_argument("--gif-from-frames", type=Path, help="build a trailer GIF from this frame dir")
    ap.add_argument("--gif-frames", type=int, default=75)
    ap.add_argument("--gif-width", type=int, default=960)
    ap.add_argument("--gif-colors", type=int, default=256)
    ap.add_argument("--gif-start", type=float, default=1.7,
                    help="skip this many seconds so the trailer opens on the title card")
    ap.add_argument("--gif-out", type=Path, default=HERE.parent / "demo-hero.gif")
    args = ap.parse_args()

    if args.gif_from_frames:
        gif_from_frames(
            args.gif_from_frames,
            args.gif_frames,
            args.gif_out,
            args.gif_width,
            args.gif_colors,
            args.gif_start,
            args.fps,
        )
        return 0

    tmp = staging()
    httpd, port = serve(tmp)
    url = f"http://127.0.0.1:{port}/index.html?still=1"
    args.out.mkdir(parents=True, exist_ok=True)

    try:
        from playwright.sync_api import sync_playwright  # type: ignore
    except Exception as exc:  # pragma: no cover
        print(f"Playwright for Python is not available: {exc}", file=sys.stderr)
        httpd.shutdown()
        shutil.rmtree(tmp, ignore_errors=True)
        return 2

    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--force-color-profile=srgb", "--hide-scrollbars"])
        page = browser.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
        page.goto(url, wait_until="load")
        page.evaluate("() => window.__STAGE_READY")
        duration = float(page.evaluate("() => window.duration()"))
        print(f"duration  {duration:.2f}s  fps {args.fps}")

        def grab(t: float, path: Path) -> None:
            page.evaluate("(t) => window.seek(t)", t)
            page.evaluate("() => window.__stabilize()")
            page.screenshot(path=str(path), caret="hide")

        if args.frames:
            end = duration if args.end is None else min(args.end, duration)
            start = max(0.0, args.start)
            first = int(round(start * args.fps))
            last = int(round(end * args.fps))
            total = max(0, last - first)
            t_begin = time.time()
            for i in range(first, last):
                t = i / args.fps
                grab(t, args.out / f"frame_{i:05d}.png")
                done = i - first + 1
                if done % 30 == 0 or i == last - 1:
                    el = time.time() - t_begin
                    eta = el / done * (total - done) if done else 0
                    print(f"  frame {i:05d}  t={t:6.2f}s  {done}/{total}  eta {eta:5.0f}s", flush=True)
        else:
            times = parse_times(args.times) if args.times else [1.6, 4.9, 7.3, 11.5, 13.6, 17.3, 20.2, 24.9, 30.2, 33.4]
            for i, t in enumerate(times):
                t = max(0.0, min(t, duration))
                path = args.out / f"still_{i + 1:02d}_{t:05.2f}s.png"
                grab(t, path)
                print(f"  {path.name}", flush=True)

        if args.check:
            print("determinism check …")
            probe = [2.0, 4.9, 9.9, 12.6, 17.2, 21.4, 25.0, 30.2, 33.0]
            hashes = []
            for round_no in range(2):
                out = []
                for t in probe:
                    p = tmp / f"_probe_{round_no}_{t}.png"
                    grab(t, p)
                    out.append(sha256(p))
                    p.unlink()
                hashes.append(out)
            ok = hashes[0] == hashes[1]
            print("  identical across seek orders:", ok)
            if not ok:
                for a, b, t in zip(hashes[0], hashes[1], probe):
                    if a != b:
                        print(f"  differs at t={t}")
                browser.close()
                httpd.shutdown()
                shutil.rmtree(tmp, ignore_errors=True)
                return 1

        browser.close()

    httpd.shutdown()
    if not args.keep_staging:
        shutil.rmtree(tmp, ignore_errors=True)

    print(f"done  {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
