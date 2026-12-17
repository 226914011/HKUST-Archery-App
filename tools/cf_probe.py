#!/usr/bin/env python3
"""一次性診斷：GitHub-hosted runner 能不能繞過 HKAA 官網的 Cloudflare challenge。

由 .github/workflows/cf-probe.yml 以 workflow_dispatch 手動執行；不是每日同步的一部分。
"""

from __future__ import annotations

import os
import sys

EVENTS_URL = (
    "https://www.archery.org.hk/category/"
    "%E8%B3%87%E8%A8%8A%E5%88%86%E9%A1%9E/"
    "%E6%9C%AC%E5%9C%B0%E8%B3%BD%E4%BA%8B%E8%B3%87%E8%A8%8A"
)


def probe_curl_cffi() -> None:
    try:
        import curl_cffi
        from curl_cffi import requests
    except Exception as error:  # pragma: no cover - 只在 runner 上跑
        print(f"[curl_cffi] IMPORT ERROR {error!r}", flush=True)
        return

    print(f"[curl_cffi] version={curl_cffi.__version__}", flush=True)
    for impersonate in ("chrome", "chrome124", "safari17_0"):
        try:
            response = requests.get(EVENTS_URL, impersonate=impersonate, timeout=40)
            text = response.text
            print(
                f"[curl_cffi] impersonate={impersonate} status={response.status_code}"
                f" bytes={len(response.content)} cf-mitigated={response.headers.get('cf-mitigated')!r}"
                f" cf-ray={response.headers.get('cf-ray')!r}"
                f" challenge={'Just a moment' in text} local_events={'本地賽事資訊' in text}",
                flush=True,
            )
        except Exception as error:
            print(f"[curl_cffi] impersonate={impersonate} ERROR {error!r}", flush=True)


def _probe_browser(label: str, channel: str | None, headed: bool) -> None:
    from playwright.sync_api import sync_playwright

    with sync_playwright() as playwright:
        try:
            browser = playwright.chromium.launch(headless=not headed, channel=channel)
        except Exception as error:
            print(f"[{label}] LAUNCH ERROR {error!r}", flush=True)
            return

        try:
            context = browser.new_context(locale="zh-HK")
            page = context.new_page()
            response = page.goto(EVENTS_URL, wait_until="domcontentloaded", timeout=60000)
            print(
                f"[{label}] first status={response.status if response else None} title={page.title()!r}",
                flush=True,
            )
            for step in range(1, 19):
                page.wait_for_timeout(5000)
                title = page.title()
                html = page.content()
                has_events = "本地賽事資訊" in html
                challenge = (
                    "Just a moment" in title
                    or "請稍候" in title
                    or "challenge-platform" in html
                    or "cf-challenge" in html
                )
                print(
                    f"[{label}] t+{step * 5}s url={page.url!r} title={title!r} bytes={len(html)}"
                    f" challenge={challenge} local_events={has_events}",
                    flush=True,
                )
                if has_events:
                    body_text = page.inner_text("body")[:200].replace("\n", " ")
                    print(f"[{label}] CONTENT: {body_text!r}", flush=True)
                    # challenge 通過後，同一個 context 的 cookie 能否繼續抓其他頁？
                    second = context.request.get(EVENTS_URL + "?page=1", timeout=60000)
                    second_text = second.text()
                    print(
                        f"[{label}] context.request page=2 status={second.status}"
                        f" bytes={len(second.body())} local_events={'本地賽事資訊' in second_text}",
                        flush=True,
                    )
                    break
        finally:
            browser.close()


def probe_playwright(headed_only: bool) -> None:
    if headed_only:
        _probe_browser("chromium-headed-xvfb", None, True)
        return

    _probe_browser("chromium-headless", None, False)
    _probe_browser("chrome-headless", "chrome", False)


def main() -> int:
    headed = os.environ.get("PROBE_HEADED") == "1"
    if headed:
        probe_playwright(headed_only=True)
        return 0

    if "--no-cffi" not in sys.argv:
        probe_curl_cffi()
    probe_playwright(headed_only=False)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
