#!/usr/bin/env python3
"""Create and validate the printable Korean five-year diary with Python 3.9+."""
import argparse
from datetime import date, timedelta
from html.parser import HTMLParser
from itertools import groupby
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

CHROME = Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
TITLE = "같은 날, 다섯 해"
GUIDE = (
    "오늘 날짜를 펼치고, 아직 쓰지 않은 칸에 연도를 적으세요. 한 해 뒤 같은 날짜에는 바로 아래 칸에 이어 쓰면 됩니다.",
    "기억해 두고 싶은 장면이나 마음을 두세 줄 적어 보세요. 한 줄이면 충분한 날도 있어요. 며칠을 건너뛰었다면 오늘 날짜부터 다시 시작하세요.",
    "2월 29일은 윤년에만 기록해요. 다음에 같은 날짜를 펼치면, 그날의 기록과 지난 기록을 한눈에 읽을 수 있어요.",
)
CSS = """
@page { size: A5 portrait; margin: 13mm 12mm 12mm 19mm; }
@page :right { margin-left: 19mm; margin-right: 12mm; }
@page :left  { margin-left: 12mm; margin-right: 19mm; }

:root {
  --ink: #25231f;
  --quiet: #4c4840;
  --rule: #76716a;
  --divider: #a39c91;
  font-family: "Apple SD Gothic Neo", "AppleGothic", "Malgun Gothic", sans-serif;
  color: var(--ink);
}
* { box-sizing: border-box; }
body, h1, h2, p { margin: 0; }
.sheet { width: 100%; height: 184mm; }
.cover, .guide, .reflection { padding: 0; }
.cover { display: flex; flex-direction: column; justify-content: center; padding-bottom: 15mm; }
.cover-mark { display: grid; grid-template-columns: repeat(5, 4mm); gap: 1.3mm; margin-bottom: 9mm; }
.cover-mark i { display: block; border-top: 1pt solid var(--ink); }
.cover h1 { font-size: 36pt; line-height: 1.1; font-weight: 800; letter-spacing: -.065em; }
.cover h1 span { display: block; }
.cover p { margin-top: 7mm; color: var(--quiet); font-size: 10pt; line-height: 1.5; }
.guide { padding-top: 22mm; }
.guide h1, .reflection h1 { font-size: 24pt; font-weight: 750; line-height: 1.2; letter-spacing: -.045em; }
.guide .prose { margin-top: 10mm; max-width: 90mm; }
.guide p { margin-bottom: 6mm; font-size: 11pt; line-height: 1.75; word-break: keep-all; }
.daily { display: grid; grid-template-rows: 24mm minmax(0, 1fr); }
.date-header { display: flex; align-items: baseline; justify-content: space-between; gap: 5mm; padding-top: 1mm; }
.date-header h1 { font-size: 31pt; line-height: 1.25; letter-spacing: -.055em; font-weight: 750; white-space: nowrap; }
.leap-note { color: var(--quiet); font-size: 9pt; white-space: nowrap; }
.entries { display: grid; grid-template-rows: repeat(5, minmax(0, 1fr)); min-height: 0; }
.entry { border-top: .25mm solid var(--divider); padding: 2.2mm 0 2.6mm; }
.entry p { font-size: 10.5pt; line-height: 5mm; font-variant-numeric: tabular-nums; }
.writing-line { height: 6.7mm; border-bottom: .22mm solid var(--rule); }
.reflection { display: grid; grid-template-rows: 19mm repeat(3, minmax(0, 1fr)); }
.reflection h1 { padding-top: 2mm; }
.reflection section { border-top: .25mm solid var(--divider); padding-top: 3mm; }
.reflection h2 { font-size: 13pt; line-height: 6mm; font-weight: 650; }
.reflection .writing-line { height: 6.75mm; }

@media print {
  .sheet { break-after: page; break-inside: avoid; }
  .sheet:last-child { break-after: auto; }
}
@media screen {
  html { background: #eae6df; }
  .sheet {
    width: 148mm; height: 210mm; margin: 8mm auto; padding: 13mm 12mm 13mm 19mm;
    background: #fff; box-shadow: 0 1mm 4mm #2b231d29;
  }
  .sheet:nth-child(even) { padding-left: 12mm; padding-right: 19mm; }
  .cover { padding-bottom: 28mm; }
  .guide { padding-top: 35mm; }
}
"""


def cover():
    return """<article class="sheet cover">
  <div class="cover-mark" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
  <h1><span>같은 날,</span> <span>다섯 해</span></h1>
  <p>하루 두세 줄, 같은 날짜에 쌓이는 다섯 해의 기록</p>
</article>"""


def guide():
    paragraphs = "\n".join(f"    <p>{paragraph}</p>" for paragraph in GUIDE)
    return f"""<article class="sheet guide">
  <h1>사용 안내</h1>
  <div class="prose">
{paragraphs}
  </div>
</article>"""


def lines(count):
    return '<div class="writing-line" aria-hidden="true"></div>' * count


def daily(day):
    key = f"{day.month:02d}-{day.day:02d}"
    note = '<p class="leap-note">윤년에만 기록해요</p>' if key == "02-29" else ""
    entry = f'    <section class="entry"><p>20__년</p>{lines(3)}</section>'
    entries = "\n".join([entry] * 5)
    return f"""<article class="sheet daily" data-day="{key}">
  <header class="date-header"><h1>{day.month}월 {day.day}일</h1>{note}</header>
  <div class="entries">
{entries}
  </div>
</article>"""


def reflection():
    prompts = ("달라진 것", "여전히 좋아하는 것", "앞으로도 기억하고 싶은 것")
    sections = "\n".join(f'  <section><h2>{prompt}</h2>{lines(6)}</section>' for prompt in prompts)
    return f"""<article class="sheet reflection">
  <h1>다섯 해를 돌아보는 페이지</h1>
{sections}
</article>"""


def document(pages):
    markup = "\n".join(pages)
    return f"""<!doctype html>
<html lang="ko" dir="ltr">
<head>
<meta charset="utf-8">
<title>{TITLE}</title>
<style>{CSS}</style>
</head>
<body>
{markup}
</body>
</html>
"""


class Audit(HTMLParser):
    def __init__(self):
        super().__init__()
        self.days = []
        self.pages = []
        self.day = None
        self.entry = None
        self.section = None
        self.heading = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = attrs.get("class", "").split()
        if tag == "article":
            self.pages.append(tuple(classes))
            if "daily" in classes:
                self.day = {"key": attrs["data-day"], "heading": "", "entries": [], "leap": ""}
                self.days.append(self.day)
        elif self.day is not None:
            if tag == "h1":
                self.heading = "heading"
            elif "leap-note" in classes:
                self.heading = "leap"
            elif tag == "section":
                self.section = "entry" in classes
                if self.section:
                    self.entry = {"lines": 0, "label": ""}
                    self.day["entries"].append(self.entry)
            elif self.section and "writing-line" in classes:
                self.entry["lines"] += 1

    def handle_endtag(self, tag):
        if tag == "article":
            self.day = None
        elif tag == "section":
            self.section = None
        elif tag in ("h1", "p"):
            self.heading = None

    def handle_data(self, text):
        if self.heading is not None:
            self.day[self.heading] += text
        elif self.section and text.strip():
            self.entry["label"] += text.strip()


def validate(html, sample=False):
    audit = Audit()
    audit.feed(html)
    audit.close()
    # Independently derive the expected month lengths from Gregorian date arithmetic.
    leap_year = date(2000, 1, 1)
    expected = [leap_year + timedelta(days=i) for i in range(366)]
    if sample:
        expected = [expected[0], expected[59]]
    expected_types = ["cover", "guide"] + ["daily"] * len(expected)
    if not sample:
        expected_types += ["reflection"]
    if audit.pages != [("sheet", name) for name in expected_types]:
        raise ValueError("페이지 구성 또는 순서가 올바르지 않습니다.")
    expected_keys = [d.strftime("%m-%d") for d in expected]
    if [day["key"] for day in audit.days] != expected_keys:
        raise ValueError("날짜의 순서, 개수 또는 중복 검증에 실패했습니다.")
    for actual, day in zip(audit.days, expected):
        key = actual["key"]
        if actual["heading"] != f"{day.month}월 {day.day}일":
            raise ValueError(f"{key} 날짜 제목이 올바르지 않습니다.")
        if actual["entries"] != [{"lines": 3, "label": "20__년"}] * 5:
            raise ValueError(f"{key} 기록 칸은 연도 표기와 줄 3개를 갖춘 5칸이어야 합니다.")
        if actual["leap"] != ("윤년에만 기록해요" if key == "02-29" else ""):
            raise ValueError(f"{key} 윤일 안내가 올바르지 않습니다.")
    months = ", ".join(f"{int(month)}월 {len(list(days))}개" for month, days in
                       groupby(expected_keys, key=lambda key: key[:2]))
    print(f"PASS 날짜 {len(expected)}개, 각 날짜 1회, 순서 일치, 2월 29일 포함")
    print(f"PASS 날짜별 5칸, 각 칸에 20__년과 3줄, 전체 {5 * len(expected):,}칸")
    print(f"PASS 전체 {len(expected_types)}페이지 예정 ({months})")


def print_pdf(html_path, pdf_path, chrome, output_pages):
    with TemporaryDirectory(prefix="five-year-chrome-") as profile:
        subprocess.run([
            str(chrome), "--headless", "--disable-gpu", "--no-first-run",
            "--no-default-browser-check", "--no-pdf-header-footer",
            f"--user-data-dir={profile}", f"--print-to-pdf={pdf_path}",
            html_path.resolve().as_uri(),
        ], check=True, timeout=150)
    pdf = pdf_path.read_bytes()
    # Chrome's uncompressed PDF page dictionaries expose one /Type /Page per sheet.
    page_count = len(re.findall(rb"/Type\s*/Page\b", pdf))
    if not pdf.startswith(b"%PDF-") or page_count != output_pages:
        raise ValueError(f"PDF 페이지 검증 실패 ({page_count}/{output_pages})")
    print(f"PASS Chrome PDF {page_count}페이지 · {pdf_path.name}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out-dir", type=Path, default=Path(__file__).resolve().parent)
    parser.add_argument("--chrome", type=Path, default=CHROME)
    parser.add_argument("--sample", action="store_true", help="표지, 안내, 1월 1일, 2월 29일만 생성")
    parser.add_argument("--html-only", action="store_true", help="PDF 변환 없이 HTML 생성")
    args = parser.parse_args()

    start = date(2024, 1, 1)
    days = [start, date(2024, 2, 29)] if args.sample else [start + timedelta(days=i) for i in range(366)]
    pages = [cover(), guide(), *(daily(day) for day in days)]
    if not args.sample:
        pages.append(reflection())
    html = document(pages)
    validate(html, sample=args.sample)

    output = args.out_dir.resolve()
    output.mkdir(parents=True, exist_ok=True)
    stem = "five-year-diary-sample" if args.sample else "five-year-diary"
    html_path = output / f"{stem}.html"
    html_path.write_text(html, encoding="utf-8")
    if not args.html_only:
        pdf_path = output / f"{stem}.pdf"
        try:
            print_pdf(html_path, pdf_path, args.chrome, len(pages))
        except (OSError, subprocess.SubprocessError, ValueError) as error:
            print(f"PDF 변환 실패. 인쇄용 HTML: {html_path}", flush=True)
            raise SystemExit(str(error)) from error


if __name__ == "__main__":
    main()
