#!/usr/bin/env python3
"""把中國香港射箭總會（HKAA）的比賽時間表同步成 App 可以直接打包的 JSON。

為什麼要這支工具
----------------
HKAA 的時間表不是 HTML 表格，而是每季一份 PDF。所以不能「在 App 裡抓」：

  1. PDF 解析需要原生函式庫，React Native 沒有現成可用的；
  2. 賽程一年只更新幾次，每次抓都是浪費使用者流量與電量；
  3. 解析規則一旦壞了，可以在這裡修，不必發新版 App。

因此流程是：維護者執行這支腳本 → 產出 JSON → JSON 進版控 → App 離線讀取。

重要陷阱
--------
這份 PDF 用 `extract_text()` 抽會爛掉（欄位交錯成 "1 1 1 8 9 / / 4 4 ..."），
必須用 `extract_tables()` 走表格模式才正確。賽事跨多日時，PDF 只在第一列
填賽事名稱與場地，之後的列只有日期，所以要「向下補值」。

用法
----
    pip install pdfplumber
    python tools/sync_hkaa_calendar.py                 # 自動找最新一季
    python tools/sync_hkaa_calendar.py --pdf x.pdf     # 用本機 PDF，不連網
    python tools/sync_hkaa_calendar.py --output src/data/hkaa-calendar.json
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import tempfile
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

INDEX_URL = (
    "https://www.archery.org.hk/category/"
    "%E8%B3%87%E8%A8%8A%E5%88%86%E9%A1%9E/"
    "%E6%9C%AC%E5%9C%B0%E8%B3%BD%E4%BA%8B%E8%B3%87%E8%A8%8A/"
    "%E9%A6%99%E6%B8%AF%E5%B0%84%E7%AE%AD%E7%B8%BD%E6%9C%83%E8%AA%8D%E5%8F%AF%E8%B3%BD%E4%BA%8B/"
    "%E9%A6%99%E6%B8%AF%E5%B0%84%E7%AE%AD%E7%B8%BD%E6%9C%83%E6%AF%94%E8%B3%BD%E6%99%82%E9%96%93%E8%A1%A8"
)

USER_AGENT = "hkust-archery-app/1.0 (+club calendar sync)"

DATE_RE = re.compile(r"^(\d{1,2})/(\d{1,2})/(\d{4})$")
TIME_RANGE_RE = re.compile(r"(\d{4})\s*-\s*(\d{4})")
SEASON_RE = re.compile(r"(20\d{2})\s*-\s*(20\d{2}|\d{2})")
CJK_RE = re.compile(r"[\u4e00-\u9fff]")

HEADER_MARKERS = ("日期", "賽事名稱")


def fetch(url: str) -> str:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read().decode("utf-8", errors="replace")


def find_newest_pdf() -> tuple[str, str]:
    """回傳最新一季的 (pdf_url, 連結文字)。頁面是新的排前面。"""
    index_html = fetch(INDEX_URL)

    # 分類頁上第一個 /content/ 連結是側邊導覽（總會架構），必須用連結文字挑。
    article_path = None
    for href, text in re.findall(
        r'<a[^>]+href="(/content/[^"]+)"[^>]*>(.*?)</a>',
        index_html,
        flags=re.IGNORECASE | re.DOTALL,
    ):
        if "比賽時間表" in re.sub(r"<[^>]+>", "", text):
            article_path = href
            break

    if article_path is None:
        # 退路：直接找 href 裡「比賽時間表」的百分號編碼
        encoded = "%E6%AF%94%E8%B3%BD%E6%99%82%E9%96%93%E8%A1%A8"
        match = re.search(r'href="([^"]*' + encoded + r'[^"]*)"', index_html)
        if match:
            article_path = match.group(1)

    if article_path is None:
        raise SystemExit("找不到時間表文章連結，官網版面可能改了")

    article_html = fetch("https://www.archery.org.hk" + article_path)

    links = re.findall(
        r'<a[^>]+href="([^"]+\.pdf)"[^>]*>(.*?)</a>',
        article_html,
        flags=re.IGNORECASE | re.DOTALL,
    )
    if not links:
        raise SystemExit("找不到任何 PDF 附件連結")

    raw_url, raw_label = links[0]
    url = raw_url if raw_url.startswith("http") else "https://www.archery.org.hk" + raw_url
    label = re.sub(r"<[^>]+>", "", raw_label)
    label = re.sub(r"\s+", " ", label).strip()
    return url, label


def download(url: str) -> Path:
    target = Path(tempfile.gettempdir()) / "hkaa-calendar.pdf"
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=60) as response:
        target.write_bytes(response.read())
    return target


def clean(cell: object) -> str:
    if cell is None:
        return ""
    text = str(cell).replace("\r", "")
    text = re.sub(r"[ \t]+", " ", text)
    return text.strip()


def split_title(raw: str) -> tuple[str | None, str | None]:
    """賽事名稱常是中英雙行，拆開比較好排版。"""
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


def parse_days(table: list[list[object]], season: str) -> list[dict]:
    events: list[dict] = []
    current: dict | None = None

    for row in table:
        cells = [clean(cell) for cell in row]
        cells += [""] * (10 - len(cells))
        lot, date_raw, name, venue, organizer, sanction, division, fmt, remarks, membership = cells[:10]

        match = DATE_RE.match(date_raw.split("\n")[0].strip())
        if not match:
            continue  # 表頭、備註列、空白列

        day, month, year = (int(part) for part in match.groups())
        iso = f"{year:04d}-{month:02d}-{day:02d}"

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
            }
            events.append(current)

        if current is None:
            continue

        current["days"].append(
            {
                "date": iso,
                "division": division or None,
                "format": fmt.replace("\n", " ") or None,
            }
        )

    for event in events:
        dates = [day["date"] for day in event["days"]]
        event["startDate"] = min(dates)
        event["endDate"] = max(dates)
        event["multiDay"] = len(set(dates)) > 1
        # 單日賽事不必重複存同一件事
        if not event["multiDay"] and len(event["days"]) == 1:
            only = event["days"][0]
            event["division"] = only["division"]
            event["format"] = only["format"]
            event.pop("days")

    events.sort(key=lambda item: (item["startDate"], item["lot"] or ""))
    return events


def extract(pdf_path: Path) -> list[dict]:
    try:
        import pdfplumber  # 延後匯入，讓 --help 在沒裝套件時也能用
    except ImportError:
        raise SystemExit("需要 pdfplumber：pip install pdfplumber")

    with pdfplumber.open(pdf_path) as pdf:
        for page in pdf.pages:
            for table in page.extract_tables():
                joined = " ".join(clean(cell) for row in table[:3] for cell in row)
                if all(marker in joined for marker in HEADER_MARKERS):
                    return table
    raise SystemExit("PDF 裡找不到含「日期 / 賽事名稱」的表格，格式可能改了")


def main() -> int:
    parser = argparse.ArgumentParser(description="同步 HKAA 比賽時間表")
    parser.add_argument("--pdf", help="用本機 PDF（除錯或離線時用）")
    parser.add_argument("--output", default="src/data/hkaa-calendar.json", help="輸出檔案路徑")
    args = parser.parse_args()

    if args.pdf:
        pdf_path = Path(args.pdf)
        source_url, label = str(pdf_path), ""
    else:
        source_url, label = find_newest_pdf()
        print(f"最新一季：{label}\n下載：{source_url}")
        pdf_path = download(source_url)

    season_match = SEASON_RE.search(label) or SEASON_RE.search(source_url)
    season = f"{season_match.group(1)}-{season_match.group(2)}" if season_match else None

    rows = extract(pdf_path)
    events = parse_days(rows, season or "")

    payload = {
        "source": {
            "url": source_url,
            "label": label,
            "season": season,
            "syncedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        },
        "eventCount": len(events),
        "events": events,
    }

    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    print(f"寫出 {len(events)} 場賽事 -> {output}")
    for event in events[:5]:
        print(f"  {event['startDate']}  {event['titleZh'] or event['titleEn']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
