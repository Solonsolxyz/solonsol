#!/usr/bin/env python3
"""Add solonsol navigation/license overlay and license page to the synced game."""

import html
import pathlib
import re
import sys

START_MARKER = "<!-- solonsol-overlay:start -->"
END_MARKER = "<!-- solonsol-overlay:end -->"

OVERLAY_CSS = """<style id="solonsol-overlay-style">
  .solonsol-back-link {
    position: fixed;
    top: 14px;
    left: 14px;
    z-index: 10000;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
    border-radius: 8px;
    border: 1px solid rgba(20, 241, 149, 0.4);
    background: #111;
    color: #EDEDED !important;
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace !important;
    font-size: 11px;
    font-weight: 500;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    text-decoration: none !important;
    line-height: 1.2;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18);
    transition: border-color .2s ease, background .2s ease, transform .2s ease;
  }
  .solonsol-back-link:hover {
    border-color: #14F195;
    background: #181818;
    transform: translateY(-1px);
  }
  /* Keep the game's hearts clear of the top-left back button */
  #hearts {
    left: calc(max(20px, env(safe-area-inset-left)) + 84px) !important;
  }
  #solonsol-credit {
    position: fixed;
    left: 50%;
    bottom: max(8px, env(safe-area-inset-bottom));
    transform: translateX(-50%);
    z-index: 9999;
    max-width: calc(100vw - 24px);
    padding: 0 4px;
    margin: 0;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
    font-size: 11px;
    font-weight: 500;
    line-height: 1.5;
    letter-spacing: 0.01em;
    text-align: center;
    white-space: nowrap;
    color: #fff;
    opacity: 0.55;
    mix-blend-mode: difference;
    pointer-events: none;
    user-select: none;
    -webkit-user-select: none;
  }
  #solonsol-credit a {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
    pointer-events: auto;
    cursor: pointer;
  }
  @media (max-width: 520px) {
    .solonsol-back-link { top: 10px; left: 10px; padding: 7px 10px; font-size: 10px; }
    #hearts {
      left: calc(max(20px, env(safe-area-inset-left)) + 78px) !important;
    }
    #solonsol-credit { font-size: 10px; }
  }
</style>"""

OVERLAY_HTML = f"""{START_MARKER}
{OVERLAY_CSS}
<a class="solonsol-back-link" href="../">← games</a>
<footer id="solonsol-credit" aria-label="Game license credit">
  <a href="./license.html" target="_blank" rel="noopener">MIT License</a> - Copyright (c) 2026 Kevin Ngo
</footer>
{END_MARKER}"""

LICENSE_PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>MIT License — Unknown Game</title>
  <style>
    :root {{ color-scheme: dark; }}
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0;
      min-height: 100vh;
      background: #050607;
      color: #EDEDED;
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      -webkit-font-smoothing: antialiased;
    }}
    .wrap {{
      max-width: 760px;
      margin: 0 auto;
      padding: 72px 22px 48px;
    }}
    .back-link {{
      position: fixed;
      top: 14px;
      left: 14px;
      display: inline-flex;
      align-items: center;
      padding: 8px 12px;
      border-radius: 8px;
      border: 1px solid rgba(20, 241, 149, 0.4);
      background: #111;
      color: #EDEDED;
      font-size: 11px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      text-decoration: none;
    }}
    .back-link:hover {{ border-color: #14F195; }}
    h1 {{
      margin: 0 0 8px;
      font-size: clamp(24px, 5vw, 36px);
      letter-spacing: 0.02em;
    }}
    p.meta {{
      margin: 0 0 26px;
      color: #8a8a8a;
      font-size: 12px;
      line-height: 1.7;
    }}
    p.meta a {{ color: #14F195; }}
    pre {{
      margin: 0;
      padding: 22px;
      overflow-x: auto;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.035);
      color: #EDEDED;
      font: inherit;
      font-size: 12.5px;
      line-height: 1.7;
      white-space: pre-wrap;
    }}
  </style>
</head>
<body>
  <a class="back-link" href="./">← back to game</a>
  <main class="wrap">
    <h1>MIT License</h1>
    <p class="meta">
      Unknown Game by Kevin Ngo —
      <a href="https://github.com/kevintngo/unknown-game" target="_blank" rel="noopener">kevintngo/unknown-game</a>.
      This page mirrors the repository's <code>LICENSE</code> file —
      <a href="./LICENSE" target="_blank" rel="noopener">view raw LICENSE</a>.
    </p>
    <pre>{license_text}</pre>
  </main>
</body>
</html>
"""


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit(f"usage: {sys.argv[0]} <game-directory>")

    dest = pathlib.Path(sys.argv[1]).resolve()
    index_path = dest / "index.html"
    license_path = dest / "LICENSE"

    if not index_path.is_file():
        raise SystemExit(f"missing {index_path}")
    if not license_path.is_file():
        raise SystemExit(f"missing {license_path}")

    page = index_path.read_text(encoding="utf-8")
    page = re.sub(
        re.escape(START_MARKER) + r".*?" + re.escape(END_MARKER) + r"\n?",
        "",
        page,
        flags=re.S,
    )

    if "</body>" not in page:
        raise SystemExit("cannot find </body> in upstream index.html")

    page = page.replace("</body>", OVERLAY_HTML + "\n</body>", 1)
    index_path.write_text(page, encoding="utf-8")

    license_text = license_path.read_text(encoding="utf-8")
    license_page = LICENSE_PAGE.format(license_text=html.escape(license_text))
    (dest / "license.html").write_text(license_page, encoding="utf-8")

    print(f"Added overlay and license page to {dest}")


if __name__ == "__main__":
    main()
