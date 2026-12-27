#!/usr/bin/env python3
"""Fail if SEO related-links render as raw/unstyled anchors on any page."""
import glob
import re
import sys

errors = []
css = open("site-extras.css", encoding="utf-8").read()
for needle in [".related-links a", ".related-links a:visited", "a:visited"]:
    if needle not in css:
        errors.append(f"site-extras.css missing {needle}")

for path in sorted(glob.glob("*.html")):
    html = open(path, encoding="utf-8").read()
    if 'style="padding:24px 16px;text-align:center;line-height:2"' in html:
        errors.append(f"{path}: raw inline related-links nav remains")
    if re.search(r"</a>\s*｜\s*<a\s", html):
        errors.append(f"{path}: visible raw separator between anchors")
    for nav in re.findall(r'<nav[^>]*aria-label="関連ページ"[^>]*>', html):
        if "related-links" not in nav and "league-links" not in nav:
            errors.append(f"{path}: related nav without styled class: {nav}")
    if "related-links" in html and "site-extras.css" not in html:
        errors.append(f"{path}: related-links without site-extras.css")

if errors:
    print("\n".join(errors))
    sys.exit(1)
print("related links styled on all pages")
