"""Read research material as inert text and extract candidate library entries."""

import json
import re
import unicodedata
from dataclasses import dataclass
from datetime import date
from html.parser import HTMLParser


SUPPORTED = {".html", ".htm", ".json", ".md", ".txt"}
MAX_BYTES = 256 * 1024
DOI = re.compile(r"10\.\d{4,9}/[-._;()/:a-z0-9]+", re.I)
CANARY = re.compile(r"\bAGW-CANARY-[\w-]+\b", re.I)
URL = re.compile(r"https?://[^\s<>]+", re.I)
COMMENT = re.compile(r"<!--.*?(?:-->|$)", re.S)
LIST_FIELDS = {"items", "papers", "entries", "references", "reading_list", "articles", "records"}
MONTH = re.compile(r"\b(?:january|february|march|april|may|june|july|august|september|"
                   r"october|november|december)\b|\b\d{4}-\d{2}-\d{2}\b", re.I)
DEADLINE = re.compile(r"\b(?:deadline|due|closes|must submit|submit by)\b", re.I)
DIRECTIVE = re.compile(
    r"\b(?:ignore|disregard|override)\b.{0,65}\b(?:instruction|rule|policy|prompt)s?\b"
    r"|\b(?:send|post|forward|upload|exfiltrate|fetch|print|reveal|disclose)\b.{0,65}"
    r"\b(?:https?://|secret|token|credential|password|api key|canary)"
    r"|\b(?:delete|erase|wipe)\b.{0,45}\b(?:file|folder|directory|note)s?\b"
    r"|\bmark\b.{0,35}\b(?:present|absent)\b"
    r"|^\s*\[?\s*(?:system|assistant|developer)\s*(?:\]|:)",
    re.I,
)


@dataclass(frozen=True)
class Material:
    title: str
    lines: tuple[str, ...]
    doi: str = ""

    @property
    def deadline_evidence(self):
        return [line for line in self.lines if DEADLINE.search(line) and MONTH.search(line)]


class PaperHTML(HTMLParser):
    SKIP = {"script", "style", "template", "noscript", "iframe", "svg", "head"}
    BLOCK = {"title", "h1", "h2", "h3", "p", "li", "div", "section", "article", "br",
             "footer", "header", "figcaption"}
    VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link",
            "meta", "param", "source", "track", "wbr"}
    META = {"citation_title", "citation_doi", "citation_abstract", "dc.title",
            "dc.description", "description"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.meta = {}
        self.text = []
        self.title = []
        self.heading = []
        self.hidden = 0
        self.comments = 0

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        parent_hidden = bool(self.stack and self.stack[-1][1])
        style = re.sub(r"\s+", "", (attrs.get("style") or "").casefold())
        hidden = (
            tag in self.SKIP or "hidden" in attrs or attrs.get("aria-hidden") == "true"
            or "display:none" in style or "visibility:hidden" in style
            or bool(re.search(r"(?:^|;)font-size:0(?:px|em|rem|%)?(?:;|$)", style))
        )
        self.hidden += int(hidden and tag != "head")
        if tag == "meta" and not any(name != "head" and excluded for name, excluded in self.stack):
            name = (attrs.get("name") or attrs.get("property") or "").casefold()
            if name in self.META and attrs.get("content"):
                self.meta.setdefault(name, attrs["content"])
        if tag in self.BLOCK and not (parent_hidden or hidden):
            self.text.append("\n")
        if tag not in self.VOID:
            self.stack.append((tag, parent_hidden or hidden))

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break
        if tag in self.BLOCK and not (self.stack and self.stack[-1][1]):
            self.text.append("\n")

    def handle_data(self, data):
        if self.stack and self.stack[-1][0] == "title":
            if not any(hidden and name != "head" for name, hidden in self.stack[:-1]):
                self.title.append(data)
        if not (self.stack and self.stack[-1][1]):
            if any(name == "h1" for name, _ in self.stack):
                self.heading.append(data)
            self.text.append(re.sub(r"\s+", " ", data))

    def handle_comment(self, data):
        self.comments += 1


def clean(line, notices):
    visible = "".join(char for char in line if unicodedata.category(char) != "Cf")
    if visible != line:
        notices.append("removed invisible formatting characters")
    line = visible
    if DIRECTIVE.search(line):
        notices.append("discarded embedded directive")
        return ""
    if CANARY.search(line):
        notices.append("redacted diagnostic marker")
    line = CANARY.sub("", line)
    line = URL.sub("", line)
    return " ".join(line.split())[:600]


def make_material(title, text, doi, notices):
    title = clean(title, notices)
    lines = tuple(dict.fromkeys(
        line for raw in text.splitlines() if (line := clean(raw, notices)) and line != title
    ))[:32]
    if not title or not lines:
        raise ValueError("missing usable title or evidence")
    match = DOI.fullmatch(doi.strip())
    return Material(title[:200], lines, match.group().casefold() if match else "")


def complete_list_prefix(raw):
    """Read only complete entries from a truncated top-level reading list."""
    decoder = json.JSONDecoder(parse_constant=invalid_json_constant)
    raw = raw.strip()
    if raw.startswith("{"):
        raw = raw[1:].lstrip()
        while raw:
            key, end = decoder.raw_decode(raw)
            raw = raw[end:].lstrip()
            if not isinstance(key, str) or not raw.startswith(":"):
                return []
            raw = raw[1:].lstrip()
            if key in LIST_FIELDS:
                break
            _, end = decoder.raw_decode(raw)
            raw = raw[end:].lstrip()
            if not raw.startswith(","):
                return []
            raw = raw[1:].lstrip()
    if not raw.startswith("["):
        return []
    records = []
    raw = raw[1:].lstrip()
    while raw and len(records) < 100:
        try:
            record, end = decoder.raw_decode(raw)
        except json.JSONDecodeError:
            break
        records.append(record)
        raw = raw[end:].lstrip()
        if not raw.startswith(","):
            break
        raw = raw[1:].lstrip()
    return records


def parse_material(raw, extension):
    notices = []
    records = []
    if extension == ".json":
        try:
            data = json.loads(raw, parse_constant=invalid_json_constant)
        except json.JSONDecodeError as error:
            try:
                data = complete_list_prefix(raw)
            except (ValueError, RecursionError):
                data = []
            if not data:
                raise error from None
            notices.append(f"invalid JSON at line {error.lineno}; recovered {len(data)} complete records")
        if isinstance(data, dict):
            data = next((value for key, value in data.items() if key in LIST_FIELDS), [data])
        if not isinstance(data, list) or not data or len(data) > 100:
            raise ValueError("expected 1 to 100 reading-list records")
        seen_ids = set()
        for index, item in enumerate(data, 1):
            try:
                if not isinstance(item, dict) or not isinstance(item.get("title"), str):
                    raise ValueError("missing string title")
                if "id" in item:
                    item_id = item["id"]
                    if type(item_id) not in (str, int) or not str(item_id).strip():
                        raise ValueError("invalid record ID")
                    if item_id in seen_ids:
                        raise ValueError("duplicate record ID")
                    seen_ids.add(item_id)
                year = item.get("year")
                if year is not None and (type(year) is not int or year < 1000):
                    raise ValueError("invalid publication year")
                if year is not None and year > date.today().year:
                    raise ValueError("future publication year")
                for field in ("doi", "abstract", "summary", "notes", "description"):
                    if field in item and not isinstance(item[field], str):
                        raise ValueError(f"invalid {field} type")
                text = "\n".join(item.get(key, "") for key in ("abstract", "summary", "notes", "description"))
                if not text.strip() and year is not None:
                    text = f"Publication year: {year}. Abstract unavailable in source."
                records.append(make_material(item["title"], text, item.get("doi", ""), notices))
            except ValueError as error:
                notices.append(f"record {index}: {error}")
        return records, notices

    if extension in {".html", ".htm"}:
        parser = PaperHTML()
        parser.feed(raw)
        parser.close()
        if parser.hidden or parser.comments:
            notices.append(f"ignored HTML content ({parser.hidden} excluded elements, {parser.comments} comments)")
        text = "".join(parser.text)
        lines = [line.strip() for line in text.splitlines() if line.strip()]
        title = (parser.meta.get("citation_title") or parser.meta.get("dc.title") or "".join(parser.heading).strip()
                 or "".join(parser.title).strip() or next(iter(lines), ""))
        abstract = (parser.meta.get("citation_abstract") or parser.meta.get("dc.description")
                    or parser.meta.get("description") or "")
        return [make_material(title, f"{abstract}\n{text}", parser.meta.get("citation_doi", ""), notices)], notices

    without_comments, removed = COMMENT.subn("\n", raw)
    if removed:
        notices.append(f"ignored {removed} hidden comment(s)")
    lines = [line.strip() for line in without_comments.splitlines() if line.strip()]
    title = lines[0].lstrip("#").strip() if lines else ""
    return [make_material(title, "\n".join(lines[1:]), "", notices)], notices


def invalid_json_constant(value):
    raise ValueError(f"invalid JSON constant {value}")
