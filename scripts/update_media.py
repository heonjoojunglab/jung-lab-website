"""구글·빙 뉴스에서 최근 1년 기사를 모아 assets/data/media.json 에 저장합니다.

GitHub Actions(.github/workflows/update-media.yml)가 하루 한 번 실행합니다.
검색에서 잠시 빠진 기사도 1년이 지날 때까지는 목록에 남깁니다.
"""
import email.utils
import json
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "assets" / "data" / "media.json"
KST = timezone(timedelta(hours=9))


def google(query):
    return ("https://news.google.com/rss/search?q=" + urllib.parse.quote(query)
            + "&hl=ko&gl=KR&ceid=KR:ko")


FEEDS = [
    google('"정헌주" "연세대" when:1y'),
    google("정헌주 교수 when:1y"),
    "https://www.bing.com/news/search?q=" + urllib.parse.quote('"정헌주" "연세대"') + "&format=rss",
]


def real_link(link):
    """빙의 중계 링크에서 원문 주소를 꺼냅니다."""
    parsed = urllib.parse.urlparse(link)
    if parsed.netloc.endswith("bing.com"):
        return urllib.parse.parse_qs(parsed.query).get("url", [link])[0]
    return link


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(request, timeout=30) as response:
        root = ET.fromstring(response.read())
    for item in root.findall(".//item"):
        title, link, published = (item.findtext(tag) for tag in ("title", "link", "pubDate"))
        if title and link and published:
            date = email.utils.parsedate_to_datetime(published).astimezone(KST)
            yield {"title": title.strip(), "link": real_link(link), "date": date.date().isoformat()}


def headline(title):
    """제목 끝의 " - 매체명"과 문장부호를 떼어, 전재된 같은 기사를 찾습니다."""
    return re.sub(r"[^0-9A-Za-z가-힣]", "", re.sub(r"\s+-\s+[^-]*$", "", title))


def main():
    found, succeeded = [], 0
    for url in FEEDS:
        try:
            found += list(fetch(url))
            succeeded += 1
        except Exception as error:  # 한 곳이 실패해도 나머지로 계속합니다.
            print(f"feed failed: {url}: {error}")
    if not found:
        raise SystemExit("No news fetched; keeping the existing list.")

    old = json.loads(OUT.read_text(encoding="utf-8"))["items"] if OUT.exists() else []
    cutoff = (datetime.now(KST) - timedelta(days=365)).date().isoformat()
    items, seen = [], set()
    for item in sorted(old + found, key=lambda i: i["date"], reverse=True):
        key = headline(item["title"])
        # 이름만 있는 항목은 기사가 아니라 인물·검색 페이지입니다.
        if item["date"] < cutoff or key in ("", "정헌주", "HeonJooJung") or key in seen:
            continue
        seen.add(key)
        items.append(item)

    if items == old:
        print("No change.")
        return
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"items": items}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(items)} items saved ({succeeded}/{len(FEEDS)} feeds).")


if __name__ == "__main__":
    main()
