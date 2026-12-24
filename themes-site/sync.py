#!/usr/bin/env python3
"""Snapshot the community theme catalog into static files for the soniv themes site.

The source catalog publishes themes in the same JSON format the app installs, so
this script only needs to copy the assets and change the branding to soniv. Run
it from the repository root or from themes-site/:

    python themes-site/sync.py
"""

import json
import re
import shutil
import sys
import urllib.request
from pathlib import Path

SOURCE = "https://themes.aerimusic.app"
SITE = "https://themes.soniv.my.id"
HERE = Path(__file__).resolve().parent
PUBLIC = HERE / "public"
MEDIA = re.compile(r"^/media/[0-9a-f]{32}\.(png|jpg|webp)$")
DEVICE = {"con", "prn", "aux", "nul"}


def valid_id(slug: str) -> bool:
    if not (3 <= len(slug) <= 40):
        return False
    if slug in DEVICE or (len(slug) == 4 and slug[:3] in {"com", "lpt"} and slug[3].isdigit()):
        return False
    return bool(re.fullmatch(r"[a-z0-9][a-z0-9-]*[a-z0-9]", slug))


def get(path: str) -> bytes:
    url = SOURCE + path
    req = urllib.request.Request(url, headers={"User-Agent": "soniv-themes-sync/1.0"})
    with urllib.request.urlopen(req, timeout=30) as response:
        return response.read()


def get_json(path: str):
    return json.loads(get(path))


def brand(text: str) -> str:
    """Replace the old branding and third-party service names in visible text."""
    text = re.sub(r"\bAeri\b", "soniv", text, flags=re.IGNORECASE)
    text = text.replace("Spicy for YouTube Music", "Spicy")
    text = text.replace("YouTube TV", "TV Theme").replace("YouTube Music", "music")
    text = text.replace("YouTube", "video")
    return text


def clean(value):
    """Apply the branding to every string in a JSON value, keeping its shape."""
    if isinstance(value, str):
        return brand(value)
    if isinstance(value, list):
        return [clean(item) for item in value]
    if isinstance(value, dict):
        return {key: clean(item) for key, item in value.items()}
    return value


def source_of(slug: str, version: int, original: str) -> str:
    prefix = ""
    head, sep, tail = original.partition(" | ")
    if sep and head.lower().startswith("better lyrics:"):
        prefix = head + " | "
    return f"{prefix}soniv themes: {SITE}/theme/{slug} v{version}"


def main() -> int:
    items = []
    page = 0
    while True:
        answer = get_json(f"/api/themes?sort=popular&page={page}&limit=100")
        items.extend(answer["items"])
        if not answer.get("more"):
            break
        page += 1
    versions = {v["slug"]: v for v in get_json("/api/versions")["items"]}

    catalog = []
    out_versions = []
    media: set[str] = set()
    skipped = []
    for item in items:
        slug = item["slug"]
        if slug in {"soniv", "classic", "aeri"} or not valid_id(slug):
            skipped.append(slug)
            continue
        version = versions.get(slug, {}).get("version", item.get("version", 1))
        detail = get_json(f"/api/themes/{slug}")["theme"]
        theme = get_json(f"/api/themes/{slug}/download")
        original_source = theme.get("source", "")

        theme = clean(theme)
        theme["id"] = slug
        theme["source"] = source_of(slug, version, original_source)
        creators = [c for c in theme.get("creators", []) if c]
        if not creators:
            creators = ["soniv"]
        theme["creators"] = creators
        # The update check requires the first creator to match `by` in /api/versions.
        by = creators[0]

        card = clean(item)
        card.pop("basedOn", None)
        card["version"] = version
        card["name"] = brand(item["name"])
        card["blurb"] = brand(item.get("blurb", ""))
        card["owner"] = {**clean(item.get("owner", {})), "name": brand(item.get("owner", {}).get("name", ""))}
        if card["owner"].get("name", "") == "soniv" or card["owner"].get("login", "") == "soniv":
            card["owner"]["name"] = "soniv"
        body = clean(detail.get("body", {}))
        if body.get("__creators"):
            body["__creators"] = creators
        if body.get("__source"):
            body["__source"] = theme["source"]
        card["body"] = body
        for key in ("image", "card"):
            if isinstance(detail.get(key), str) and MEDIA.fullmatch(detail[key]):
                card[key] = detail[key]

        for candidate in (card.get("image"), card.get("card"), detail.get("image"), detail.get("card")):
            if isinstance(candidate, str) and MEDIA.fullmatch(candidate):
                media.add(candidate)

        (PUBLIC / "themes").mkdir(parents=True, exist_ok=True)
        (PUBLIC / "themes" / f"{slug}.json").write_text(json.dumps(theme, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        catalog.append(card)
        out_versions.append({
            "slug": slug,
            "version": version,
            "name": card["name"],
            "by": by,
            "changelog": brand(versions.get(slug, {}).get("changelog", "")),
        })

    catalog.sort(key=lambda c: (-c.get("downloads", 0), c["slug"]))
    out_versions.sort(key=lambda v: v["slug"])
    (PUBLIC / "catalog.json").write_text(json.dumps({"items": catalog}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    (PUBLIC / "versions.json").write_text(json.dumps({"items": out_versions}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")

    (PUBLIC / "media").mkdir(parents=True, exist_ok=True)
    for path in sorted(media):
        target = PUBLIC / path.lstrip("/")
        if not target.exists():
            target.write_bytes(get(path))

    print(f"synced {len(catalog)} themes, {len(out_versions)} versions, {len(media)} images (skipped {', '.join(skipped)})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
