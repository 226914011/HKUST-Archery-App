#!/usr/bin/env python3
"""把 HKAA 賽事與香港公眾假期同步成 App 可以直接打包的 JSON。

三個來源
--------
1. **本地賽事資訊（HTML 分類頁）** —— 權威來源。
   帶有精確時間（08:00–18:00）、報名截止日期、以及「已上載比賽流程」等公告。
2. **比賽時間表（PDF）** —— 補充賽季全貌與組別／賽制。
   PDF 裡沒有的賽事（或還沒公布詳情的）由這裡補上。
3. **GovHK 公眾假期** —— 每年的公眾假期表。

合併規則
--------
以 HTML 為準：同一場賽事兩邊都有時，日期與時間用 HTML，組別／賽制用 PDF。
只有 PDF 有的賽事仍然保留（標記 sources=["pdf"]），這樣行事曆不會缺賽季後段的賽事。

為什麼解析放在工具而不是 App
--------------------------
PDF 解析需要原生函式庫；而且賽程一年只更新幾次，沒必要讓每支手機下載解析。
工具壞了可以在這裡修，不必發新版 App。

PDF 的陷阱
----------
用 `page.extract_text()` 抽會爛掉（欄位交錯成 "1 1 1 8 9 / / 4 4 ..."），
必須用 `extract_tables()`。跨日賽事只有第一列填名稱與場地，要向下補值。

用法
----
    pip install pdfplumber
    python tools/sync_hkaa_calendar.py
    python tools/sync_hkaa_calendar.py --pdf 本機檔案.pdf --pages 2
"""

from __future__ import annotations

import argparse
import html as html_lib
import json
import platform
import re
import sys
import tempfile
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

SITE = "https://www.archery.org.hk"
# HKAA 官網在 Cloudflare 後面：Python 預設的 UA（以及 curl/…）會被 challenge 成
# 403（cf-mitigated: challenge）。用一般瀏覽器的請求標頭，GitHub Actions 的
# runner 才抓得到公開頁面；本機同步也走同一組標頭。
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
REQUEST_HEADERS = {
    "User-Agent": USER_AGENT,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "zh-HK,zh;q=0.9,en;q=0.8",
}

CALENDAR_INDEX_URL = (
    SITE
    + "/category/"
    "%E8%B3%87%E8%A8%8A%E5%88%86%E9%A1%9E/"
    "%E6%9C%AC%E5%9C%B0%E8%B3%BD%E4%BA%8B%E8%B3%87%E8%A8%8A/"
    "%E9%A6%99%E6%B8%AF%E5%B0%84%E7%AE%AD%E7%B8%BD%E6%9C%83%E8%AA%8D%E5%8F%AF%E8%B3%BD%E4%BA%8B/"
    "%E9%A6%99%E6%B8%AF%E5%B0%84%E7%AE%AD%E7%B8%BD%E6%9C%83%E6%AF%94%E8%B3%BD%E6%99%82%E9%96%93%E8%A1%A8"
)

LOCAL_EVENTS_URL = (
    SITE
    + "/category/"
    "%E8%B3%87%E8%A8%8A%E5%88%86%E9%A1%9E/"
    "%E6%9C%AC%E5%9C%B0%E8%B3%BD%E4%BA%8B%E8%B3%87%E8%A8%8A"
)

HOLIDAY_YEAR_URL = "https://www.gov.hk/tc/about/abouthk/holiday/{year}.htm"

DATE_RE = re.compile(r"^(\d{1,2})/(\d{1,2})/(\d{4})$")
TIME_RANGE_RE = re.compile(r"(\d{4})\s*-\s*(\d{4})")
SEASON_RE = re.compile(r"(20\d{2})\s*-\s*(20\d{2}|\d{2})")
CJK_RE = re.compile(r"[\u4e00-\u9fff]")
TAG_RE = re.compile(r"<[^>]+>")
UPDATE_SUFFIX_RE = re.compile(r"\s*[（(]\s*更新\s*[:：].*?[)）]\s*$")
WS_RE = re.compile(r"\s+")

HEADER_MARKERS = ("日期", "賽事名稱")

CLOUDFLARE_TRACE_URL = "https://www.cloudflare.com/cdn-cgi/trace"


# ---------------------------------------------------------------------------
# HTTP
# ---------------------------------------------------------------------------


def _compact(text: str, limit: int = 200) -> str:
    single = WS_RE.sub(" ", text).strip()
    return single if len(single) <= limit else single[:limit] + "…"


def _header_summary(headers) -> str:
    """只列出與 Cloudflare 判斷有關的回應標頭，避免日誌被雜訊淹沒。"""
    keys = (
        "server",
        "cf-ray",
        "cf-mitigated",
        "cf-cache-status",
        "content-type",
        "content-length",
        "location",
    )
    return " ".join(f"{key}={headers.get(key)}" for key in keys if headers.get(key))


def _report_http_error(error: urllib.error.HTTPError, url: str, started: float) -> None:
    body = error.read().decode("utf-8", errors="replace")
    title_match = re.search(r"<title[^>]*>(.*?)</title>", body, re.S | re.IGNORECASE)
    title = _compact(strip_html(title_match.group(1))) if title_match else ""
    print(
        f"    ← HTTP {error.code} {url} {time.monotonic() - started:.1f}s"
        f" | {_header_summary(error.headers)} | title={title!r}",
        flush=True,
    )
    excerpt = _compact(strip_html(body), 300)
    if excerpt:
        print(f"      body: {excerpt!r}", flush=True)


def print_environment() -> None:
    """GitHub Actions 日誌用：環境與對外 IP（失敗不影響同步）。"""
    print(f"環境：Python {sys.version.split()[0]} / {platform.platform()}", flush=True)
    print(f"User-Agent：{REQUEST_HEADERS['User-Agent']}", flush=True)
    try:
        request = urllib.request.Request(CLOUDFLARE_TRACE_URL, headers=REQUEST_HEADERS)
        with urllib.request.urlopen(request, timeout=15) as response:
            trace = response.read().decode("utf-8", errors="replace")
    except Exception as error:  # 只是診斷資訊，不能讓同步因此失敗
        print(f"對外網路資訊取得失敗：{error!r}", flush=True)
        return

    wanted = ("ip", "loc", "colo", "tls", "http", "uag")
    values = {}
    for line in trace.splitlines():
        key, _, value = line.partition("=")
        if key in wanted:
            values[key] = value
    print(
        "對外網路（Cloudflare trace）：" + " ".join(f"{key}={values.get(key, '')}" for key in wanted),
        flush=True,
    )


def fetch(url: str) -> str:
    print(f"  → GET {url}", flush=True)
    request = urllib.request.Request(url, headers=REQUEST_HEADERS)
    started = time.monotonic()
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            body = response.read()
            print(
                f"    ← {response.status} {len(body)} bytes {time.monotonic() - started:.1f}s"
                f" | {_header_summary(response.headers)}",
                flush=True,
            )
            if response.geturl() != url:
                print(f"      redirect → {response.geturl()}", flush=True)
            return decode_cf_emails(body.decode("utf-8", errors="replace"))
    except urllib.error.HTTPError as error:
        # Cloudflare 的 403 是 HTML challenge，只看 status code 分不出是 UA、IP
        # 還是官網改版；把辨識資訊印出來，GitHub Actions 的日誌才查得出原因。
        _report_http_error(error, url, started)
        raise
    except Exception as error:
        print(f"    ← 連線失敗 {time.monotonic() - started:.1f}s：{error!r}", flush=True)
        raise


# ---------------------------------------------------------------------------
# Cloudflare 郵件保護
#
# 官網的電郵全部被 Cloudflare 換成 `<a href="/cdn-cgi/l/email-protection#<hex>">
# [email protected]</a>`，真正地址由前端 JS 還原。如果不解碼，App 上就會出現
# 一串「[email protected]」——看起來像被遮蔽，其實是抓到了佔位符。
#
# 解碼方式：hex 的第一個 byte 是金鑰，其餘每個 byte 與金鑰 XOR 就是原文。
# ---------------------------------------------------------------------------

CFEMAIL_ANCHOR_RE = re.compile(
    r'<a[^>]+href="[^"]*?/cdn-cgi/l/email-protection#([0-9a-fA-F]+)"[^>]*>.*?</a>',
    re.S,
)
CFEMAIL_ATTR_RE = re.compile(r'data-cfemail="([0-9a-fA-F]+)"')


def decode_cfemail(encoded: str) -> str:
    data = bytes.fromhex(encoded)
    if not data:
        return ""
    key = data[0]
    return bytes(byte ^ key for byte in data[1:]).decode("utf-8", errors="replace")


def decode_cf_emails(html: str) -> str:
    if "email-protection" not in html and "data-cfemail" not in html:
        return html

    html = CFEMAIL_ANCHOR_RE.sub(lambda match: decode_cfemail(match.group(1)), html)
    html = CFEMAIL_ATTR_RE.sub(lambda match: decode_cfemail(match.group(1)), html)
    return html


def encode_cfemail(address: str, key: int = 0x42) -> str:
    """只給自我測試用：產生 Cloudflare 格式的 hex。"""
    payload = bytes([key] + [byte ^ key for byte in address.encode("utf-8")])
    return payload.hex()


BLOCK_TAG_RE = re.compile(
    r"</?(?:p|div|tr|td|th|li|ul|ol|h[1-6]|table|tbody|thead|br|hr|section|article)\b[^>]*>",
    re.I,
)


def strip_html(raw: str) -> str:
    # 區塊標籤換成空白，行內標籤（span/strong/a…）直接移除：
    # 否則「<strong>已上載</strong>名單」會變成「已上載 名單」，中文被切開。
    text = BLOCK_TAG_RE.sub(" ", raw)
    text = TAG_RE.sub("", text)
    # 一定要用 unescape：官網混用 &nbsp; 與 &#160;，只做字串取代會留下 &#160;
    text = html_lib.unescape(text)
    return WS_RE.sub(" ", text).strip()


def iso_from_parts(year: int, month: int, day: int) -> str:
    return f"{year:04d}-{month:02d}-{day:02d}"


def normalize_title(title: str) -> str:
    return WS_RE.sub("", UPDATE_SUFFIX_RE.sub("", title))


# 官網的標題會加上賽季與資格賽標註，同一場賽事在 PDF 與網頁寫法不同：
#   網頁「2026-2027年度香港盾射箭比賽 (海外賽事資格計分賽) (集訓隊資格計分賽)」
#   PDF 「香港盾射箭比賽」
# 所以比對時要剝掉賽季前綴、括號註記、結尾年份與空白。
SEASON_PREFIX_RE = re.compile(r"^\s*20\d{2}\s*[-–]\s*(?:20\d{2}|\d{2})\s*年度?")
YEAR_SUFFIX_RE = re.compile(r"\s*20\d{2}(?:\s*/\s*\d{2})?\s*$")
PAREN_NOTE_RE = re.compile(r"[（(][^）)]*[）)]")
NOISE_RE = re.compile(r"[\s\-–—_:：、，,.·•]+")

# 顯示用：只剝掉明確的賽季標籤，其餘保留（HTML 是權威來源）
SEASON_LABEL_RE = re.compile(r"^\s*20\d{2}\s*[-–]\s*(?:20\d{2}|\d{2})\s*年度\s*")


def display_title(title: str) -> str:
    return SEASON_LABEL_RE.sub("", title).strip()


def match_key(title: str) -> str:
    text = SEASON_PREFIX_RE.sub("", title)
    text = YEAR_SUFFIX_RE.sub("", text)
    text = PAREN_NOTE_RE.sub("", text)
    return NOISE_RE.sub("", text)


# ---------------------------------------------------------------------------
# 來源 1：本地賽事資訊（HTML，權威）
# ---------------------------------------------------------------------------

NODE_SPLIT_RE = re.compile(r'<div id="node-\d+" class="node[^"]*node-type-event[^"]*"')
TITLE_RE = re.compile(r'<h2 class="title"><a href="([^"]+)"[^>]*>(.*?)</a></h2>', re.S)
DATE_ITEM_RE = re.compile(r'<span class="date-display-(?:single|range)">(.*?)</span>\s*</div>', re.S)
FIELD_ITEM_RE = re.compile(r'<div class="field-item [^"]*">(.*?)</div>', re.S)
CONTENT_RE = re.compile(r'<div class="content clearfix">(.*?)<div class="actions', re.S)
PARA_RE = re.compile(r"<p[^>]*>(.*?)</p>", re.S)
ATTACHMENTS_RE = re.compile(r"(\d+)\s*個附加檔案")
DEADLINE_RE = re.compile(
    r"報名截止日期\s*[:：]?\s*(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日\s*(上午|下午)?\s*(\d{1,2})?\s*時?"
)


def parse_web_events(pages: int) -> list[dict]:
    events: list[dict] = []
    seen_titles: set[str] = set()

    for page in range(pages):
        url = LOCAL_EVENTS_URL if page == 0 else f"{LOCAL_EVENTS_URL}?page={page}"
        try:
            html = fetch(url)
        except Exception as error:  # 網路問題不該讓整次同步失敗
            print(f"  ! 讀取第 {page + 1} 頁失敗：{error}")
            break

        chunks = NODE_SPLIT_RE.split(html)[1:]
        if not chunks:
            break

        for chunk in chunks:
            title_match = TITLE_RE.search(chunk)
            if not title_match:
                continue

            href, raw_title = title_match.group(1), strip_html(title_match.group(2))
            title = UPDATE_SUFFIX_RE.sub("", raw_title).strip()
            if not title or normalize_title(title) in seen_titles:
                continue

            dates = parse_web_dates(chunk)
            if not dates:
                continue

            content_match = CONTENT_RE.search(chunk)
            content = content_match.group(1) if content_match else ""

            announcements = [
                strip_html(paragraph)
                for paragraph in PARA_RE.findall(content)
                if strip_html(paragraph) and "活動日期" not in strip_html(paragraph)
            ]

            deadline = parse_deadline(content)
            attachments = ATTACHMENTS_RE.search(chunk)

            events.append(
                {
                    "title": title,
                    "url": href if href.startswith("http") else SITE + href,
                    "dates": dates,
                    "announcements": announcements,
                    "registrationDeadline": deadline,
                    "attachmentCount": int(attachments.group(1)) if attachments else 0,
                    "sources": ["web"],
                }
            )
            seen_titles.add(normalize_title(title))

    return events


def parse_web_dates(chunk: str) -> list[dict]:
    results: list[dict] = []

    for item in FIELD_ITEM_RE.findall(chunk):
        plain = strip_html(item)
        date_match = re.search(r"(\d{1,2})/(\d{1,2})/(\d{4})", plain)
        if not date_match:
            continue

        day, month, year = (int(part) for part in date_match.groups())
        start = re.search(r'date-display-start">([\d:]+)', item)
        end = re.search(r'date-display-end">([\d:]+)', item)

        results.append(
            {
                "date": iso_from_parts(year, month, day),
                "startTime": start.group(1) if start else None,
                "endTime": end.group(1) if end else None,
            }
        )

    return results


def parse_deadline(content: str) -> str | None:
    plain = strip_html(content)
    match = DEADLINE_RE.search(plain)
    if not match:
        return None

    year, month, day, meridiem, hour = match.groups()
    clock = ""
    if hour:
        value = int(hour)
        if meridiem == "下午" and value < 12:
            value += 12
        if meridiem == "上午" and value == 12:
            value = 0
        clock = f"T{value:02d}:00"

    return f"{iso_from_parts(int(year), int(month), int(day))}{clock}"


# ---------------------------------------------------------------------------
# 來源 2：比賽時間表 PDF
# ---------------------------------------------------------------------------


def find_calendar_pdf() -> tuple[str, str]:
    index_html = fetch(CALENDAR_INDEX_URL)

    article_path = None
    for href, text in re.findall(
        r'<a[^>]+href="(/content/[^"]+)"[^>]*>(.*?)</a>',
        index_html,
        flags=re.IGNORECASE | re.DOTALL,
    ):
        if "比賽時間表" in strip_html(text):
            article_path = href
            break

    if article_path is None:
        encoded = "%E6%AF%94%E8%B3%BD%E6%99%82%E9%96%93%E8%A1%A8"
        match = re.search(r'href="([^"]*' + encoded + r'[^"]*)"', index_html)
        article_path = match.group(1) if match else None

    if article_path is None:
        raise SystemExit("找不到時間表文章連結，官網版面可能改了")

    article_html = fetch(SITE + article_path)
    links = re.findall(
        r'<a[^>]+href="([^"]+\.pdf)"[^>]*>(.*?)</a>',
        article_html,
        flags=re.IGNORECASE | re.DOTALL,
    )
    if not links:
        raise SystemExit("找不到任何 PDF 附件連結")

    raw_url, raw_label = links[0]
    url = raw_url if raw_url.startswith("http") else SITE + raw_url
    return url, WS_RE.sub(" ", strip_html(raw_label)).strip()


def download(url: str) -> Path:
    target = Path(tempfile.gettempdir()) / "hkaa-calendar.pdf"
    print(f"  → GET {url}（PDF）", flush=True)
    request = urllib.request.Request(url, headers=REQUEST_HEADERS)
    started = time.monotonic()
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            body = response.read()
            print(
                f"    ← {response.status} {len(body)} bytes {time.monotonic() - started:.1f}s"
                f" | {_header_summary(response.headers)}",
                flush=True,
            )
            target.write_bytes(body)
    except urllib.error.HTTPError as error:
        _report_http_error(error, url, started)
        raise
    except Exception as error:
        print(f"    ← 連線失敗 {time.monotonic() - started:.1f}s：{error!r}", flush=True)
        raise
    return target


def clean_cell(cell: object) -> str:
    if cell is None:
        return ""
    text = str(cell).replace("\r", "")
    return re.sub(r"[ \t]+", " ", text).strip()


def split_title(raw: str) -> tuple[str | None, str | None]:
    lines = [line.strip() for line in raw.split("\n") if line.strip()]
    if not lines:
        return None, None
    zh = next((line for line in lines if CJK_RE.search(line)), None)
    en = next((line for line in lines if not CJK_RE.search(line)), None)
    if zh is None:
        return None, " ".join(lines)
    if en is None:
        en = next((line for line in lines if line != zh), None)
    return zh, en


def split_venue(raw: str) -> tuple[str | None, str | None]:
    lines = [line.strip() for line in raw.split("\n") if line.strip()]
    if not lines:
        return None, None
    if len(lines) == 1:
        return None, lines[0]
    return lines[0], " ".join(lines[1:])


def extract_pdf_table(pdf_path: Path) -> list[list[object]]:
    try:
        import pdfplumber  # 延後匯入，讓 --help 在沒裝套件時也能用
    except ImportError:
        raise SystemExit("需要 pdfplumber：pip install pdfplumber")

    with pdfplumber.open(pdf_path) as pdf:
        for page in pdf.pages:
            for table in page.extract_tables():
                joined = " ".join(clean_cell(cell) for row in table[:3] for cell in row)
                if all(marker in joined for marker in HEADER_MARKERS):
                    return table
    raise SystemExit("PDF 裡找不到含「日期 / 賽事名稱」的表格，格式可能改了")


def parse_pdf_events(table: list[list[object]]) -> list[dict]:
    events: list[dict] = []
    current: dict | None = None

    for row in table:
        cells = [clean_cell(cell) for cell in row]
        cells += [""] * (10 - len(cells))
        lot, date_raw, name, venue, organizer, sanction, division, fmt, remarks, membership = cells[:10]

        match = DATE_RE.match(date_raw.split("\n")[0].strip())
        if not match:
            continue

        day, month, year = (int(part) for part in match.groups())
        iso = iso_from_parts(year, month, day)

        if name:
            title_zh, title_en = split_title(name)
            venue_code, venue_name = split_venue(venue)
            times = TIME_RANGE_RE.search(remarks)
            current = {
                "lot": lot or None,
                "titleZh": title_zh,
                "titleEn": title_en,
                "venueCode": venue_code,
                "venue": venue_name,
                "organizer": organizer or None,
                "sanctioned": sanction.strip().lower() == "yes",
                "remarks": re.sub(r"\s*\d{4}\s*-\s*\d{4}", "", remarks).strip() or None,
                "startTime": f"{times.group(1)[:2]}:{times.group(1)[2:]}" if times else None,
                "endTime": f"{times.group(2)[:2]}:{times.group(2)[2:]}" if times else None,
                "membershipEligible": membership.startswith("是") if membership else None,
                "days": [],
                "sources": ["pdf"],
            }
            events.append(current)

        if current is None:
            continue

        current["days"].append(
            {
                "date": iso,
                "division": division or None,
                "format": fmt.replace("\n", " ") or None,
                "startTime": None,
                "endTime": None,
            }
        )

    return events


# ---------------------------------------------------------------------------
# 來源 3：公眾假期
# ---------------------------------------------------------------------------


HOLIDAY_ROW_RE = re.compile(
    r'<td class="desc"[^>]*>(.*?)</td>\s*<td class="date"[^>]*>(.*?)</td>',
    re.S,
)


def parse_holidays(years: list[int]) -> list[dict]:
    holidays: dict[str, str] = {}

    for year in years:
        try:
            html = fetch(HOLIDAY_YEAR_URL.format(year=year))
        except Exception as error:
            print(f"  ! 讀取 {year} 年公眾假期失敗：{error}")
            continue

        for raw_name, raw_date in HOLIDAY_ROW_RE.findall(html):
            name = strip_html(raw_name)
            date_text = strip_html(raw_date)
            if not name or name == "每個星期日" or not date_text:
                continue

            match = re.search(r"(\d{1,2})\s*月\s*(\d{1,2})\s*日", date_text)
            if not match:
                continue

            month, day = (int(part) for part in match.groups())
            holidays[iso_from_parts(year, month, day)] = name

    return [{"date": date, "name": name} for date, name in sorted(holidays.items())]


# ---------------------------------------------------------------------------
# 合併
# ---------------------------------------------------------------------------


def add_days(iso: str, days: int) -> str:
    from datetime import timedelta

    base = datetime.strptime(iso, "%Y-%m-%d")
    return (base + timedelta(days=days)).strftime("%Y-%m-%d")


def filter_to_season(web_events: list[dict], pdf_events: list[dict]) -> list[dict]:
    """
    分類頁會一直往回列到舊賽季。用 PDF 的賽季範圍當界線，
    避免把去年的賽事混進今年的行事曆。
    """
    pdf_dates = [day["date"] for event in pdf_events for day in event.get("days", [])]
    if not pdf_dates:
        return web_events

    start = add_days(min(pdf_dates), -60)
    end = add_days(max(pdf_dates), 120)

    kept = [
        event
        for event in web_events
        if any(start <= item["date"] <= end for item in event["dates"])
    ]
    dropped = len(web_events) - len(kept)
    if dropped:
        print(f"  略過 {dropped} 場不在賽季範圍（{start} ~ {end}）的舊賽事")
    return kept


def merge(web_events: list[dict], pdf_events: list[dict]) -> list[dict]:
    def dates_of(event: dict) -> set[str]:
        days = event.get("days") or []
        return {day["date"] for day in days}

    pdf_by_key: dict[str, list[dict]] = {}
    for event in pdf_events:
        key = match_key(event.get("titleZh") or event.get("titleEn") or "")
        if key:
            pdf_by_key.setdefault(key, []).append(event)

    used: set[int] = set()
    merged: list[dict] = []

    for web in web_events:
        key = match_key(web["title"])
        web_dates = {item["date"] for item in web["dates"]}

        candidates = [event for event in pdf_by_key.get(key, []) if id(event) not in used]
        # 先找日期有重疊的；名稱正規化後完全相同且只有一個候選時，也視為同一場
        base = next((event for event in candidates if dates_of(event) & web_dates), None)
        if base is None and len(candidates) == 1:
            base = candidates[0]

        if base is None:
            # 只有 HTML 有：仍是一場真實賽事，只是沒有組別／場地
            days = [
                {"date": item["date"], "division": None, "format": None,
                 "startTime": item["startTime"], "endTime": item["endTime"]}
                for item in web["dates"]
            ]
            merged.append(
                {
                    "lot": None,
                    "titleZh": display_title(web["title"]),
                    "titleEn": None,
                    "venueCode": None,
                    "venue": None,
                    "organizer": None,
                    "sanctioned": True,
                    "remarks": None,
                    "startTime": None,
                    "endTime": None,
                    "membershipEligible": None,
                    "days": days,
                    "url": web["url"],
                    "announcements": web["announcements"],
                    "registrationDeadline": web["registrationDeadline"],
                    "sources": ["web"],
                }
            )
            continue

        used.add(id(base))

        # 兩邊都有：HTML 的日期／時間為準，PDF 的組別／賽制保留
        times_by_date = {item["date"]: item for item in web["dates"]}
        days = []
        for day in base.get("days", []):
            override = times_by_date.pop(day["date"], None)
            days.append(
                {
                    **day,
                    "startTime": override["startTime"] if override else day.get("startTime"),
                    "endTime": override["endTime"] if override else day.get("endTime"),
                }
            )

        # HTML 多了 PDF 沒有的日期
        for _, item in sorted(times_by_date.items()):
            days.append(
                {"date": item["date"], "division": None, "format": None,
                 "startTime": item["startTime"], "endTime": item["endTime"]}
            )

        merged.append(
            {
                **base,
                "titleZh": display_title(web["title"]),
                "days": days,
                "url": web["url"],
                "announcements": web["announcements"],
                "registrationDeadline": web["registrationDeadline"],
                "sources": ["web", "pdf"],
            }
        )

    # 只剩 PDF 的賽事（賽季後段、官網還沒公布詳情）
    for events in pdf_by_key.values():
        for event in events:
            if id(event) not in used:
                merged.append(event)

    for event in merged:
        days = event.get("days") or []
        dates = [day["date"] for day in days] or [event.get("startDate") or "1970-01-01"]

        event["startDate"] = min(dates)
        event["endDate"] = max(dates)
        event["multiDay"] = len(set(dates)) > 1
        event["days"] = sorted(days, key=lambda item: item["date"])

        # 單日賽事的組別／賽制提到最上層，畫面不用分兩種情況
        if not event["multiDay"] and len(days) == 1:
            event.setdefault("division", days[0]["division"])
            event.setdefault("format", days[0]["format"])

    merged.sort(key=lambda item: (item["startDate"], item.get("titleZh") or ""))
    return merged


def self_test() -> int:
    """不需要網路的自我檢查：郵件解碼、實體還原、標題配對。"""
    failures: list[str] = []

    def check(name: str, actual: object, expected: object) -> None:
        if actual != expected:
            failures.append(f"{name}：得到 {actual!r}，預期 {expected!r}")

    address = "hkaa@archery.org.hk"
    encoded = encode_cfemail(address)
    check("cfemail 解碼", decode_cfemail(encoded), address)

    anchor = f'<a href="/cdn-cgi/l/email-protection#{encoded}" title="x">[email&nbsp;protected]</a>'
    check("cfemail 還原錨點", decode_cf_emails(anchor), address)

    check("數字實體", strip_html("a&#160;b"), "a b")
    check("命名實體", strip_html("a&nbsp;b"), "a b")
    check("尖括號實體", strip_html("a &lt;b&gt;"), "a <b>")
    check("行內標籤不切開中文", strip_html("<strong>已上載</strong>參加者名單"), "已上載參加者名單")
    check("區塊標籤要分開", strip_html("<p>甲</p><p>乙</p>"), "甲 乙")

    check("賽季前綴", match_key("2026-2027年度香港盃射箭比賽"), match_key("香港盃射箭比賽"))
    check("括號註記", match_key("香港盾射箭比賽 (海外賽事資格計分賽)"), match_key("香港盾射箭比賽"))
    check("年度後綴", match_key("香港大專聯校射箭錦標賽 2026"), match_key("香港大專聯校射箭錦標賽2026"))

    if failures:
        for failure in failures:
            print(f"FAIL {failure}")
        return 1

    print("self-test 全部通過")
    return 0


def main() -> int:
    if "--selftest" in sys.argv:
        return self_test()

    parser = argparse.ArgumentParser(description="同步 HKAA 賽事與香港公眾假期")
    parser.add_argument("--pdf", help="用本機 PDF（除錯或離線時用）")
    parser.add_argument("--pages", type=int, default=3, help="抓幾頁本地賽事資訊（預設 3）")
    parser.add_argument("--output", default="src/data/hkaa-calendar.json")
    parser.add_argument("--holiday-years", default="2026,2027")
    args = parser.parse_args()

    print_environment()

    print(f"讀取本地賽事資訊（{args.pages} 頁）…")
    web_events = parse_web_events(args.pages)
    print(f"  取得 {len(web_events)} 場")

    if args.pdf:
        pdf_path = Path(args.pdf)
        source_url, label = str(pdf_path), ""
        print(f"使用本機 PDF：{pdf_path}")
    else:
        source_url, label = find_calendar_pdf()
        print(f"  最新時間表：{label}")
        pdf_path = download(source_url)

    pdf_events = parse_pdf_events(extract_pdf_table(pdf_path))
    print(f"  PDF 取得 {len(pdf_events)} 場")

    web_events = filter_to_season(web_events, pdf_events)

    years = [int(year) for year in args.holiday_years.split(",") if year.strip()]
    holidays = parse_holidays(years)
    print(f"  公眾假期 {len(holidays)} 天（{', '.join(map(str, years))}）")

    events = merge(web_events, pdf_events)

    season_match = SEASON_RE.search(label)
    season = f"{season_match.group(1)}-{season_match.group(2)}" if season_match else None

    payload = {
        "source": {
            "url": source_url,
            "eventsUrl": LOCAL_EVENTS_URL,
            "holidaysUrl": HOLIDAY_YEAR_URL.format(year=""),
            "label": label,
            "season": season,
            "syncedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        },
        "eventCount": len(events),
        "events": events,
        "holidays": holidays,
    }

    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    stats = {"web": 0, "pdf": 0, "web+pdf": 0}
    for event in events:
        key = "+".join(event.get("sources", []))
        stats[key] = stats.get(key, 0) + 1

    print(f"寫出 {len(events)} 場 -> {output}")
    print(f"  來源分佈：{stats}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
