#!/usr/bin/env bash
# Release notes from commits since the previous tag.
#
# Usage (from the repo root):  bash scripts/release-notes.sh [prev-tag]
#                               bash scripts/release-notes.sh --check
#
# This repo writes subjects as `area: what changed`, so the AREA is the section.
# The workflow used to categorize by `feat:`/`fix:` prefixes, which almost
# nothing here matches — 9 of 362 subjects reached a real bucket, the rest piled
# into one "Other Changes" list beside 207 identical "bench: refresh results"
# lines. Rules:
#   - merge and release commits dropped; repeated subjects deduped
#   - `area: body` becomes a section; prose subjects (no bare-word prefix) go
#     to the tail
#   - sections smaller than MIN_SECTION, plus bench/test/ci work, fold into one
#     collapsed Housekeeping block, so the page stays a table of contents
set -eo pipefail

REPO="QQSHI13/fox-agent"
MIN_SECTION=6
NOISE='^(bench|test|tests|ci|build|chore|deps|release)$'

# --check: verify the parser accounts for every commit exactly once.
CHECK=0
[ "${1:-}" = "--check" ] && { CHECK=1; shift; }

if [ -n "${1:-}" ]; then
  PREV_TAG="$1"
else
  # Newest tag by creation time, excluding the release being cut now.
  cur="v${VERSION:-$(grep -m1 '"version"' package.json | sed -E 's/.*"version": *"([^"]+)".*/\1/')}"
  PREV_TAG=$(git tag --sort=-creatordate | grep -E "^v[0-9]+\.[0-9]+" | grep -vx "$cur" | head -1 || true)
fi
RANGE="${PREV_TAG:+${PREV_TAG}..}HEAD"
# In CI the release tag IS HEAD; link the compare URL to the tag so it resolves.
TIP="HEAD"
[ -n "${VERSION:-}" ] && TIP="v${VERSION}"

# area \t body. The area is the token before ':' only when it is a bare
# lowercase word — "per-node converge: stage A" is prose, and treating it as an
# area invented dozens of one-line sections.
ROWS=$(git log --format='%s' --no-merges "$RANGE" \
  | grep -vE '^(release v|Merge )' \
  | awk '!seen[$0]++' \
  | awk '
    {
      subj = $0
      colon = index(subj, ":")
      a = "other"
      body = subj
      if (colon > 1) {
        head = substr(subj, 1, colon - 1)
        if (head == tolower(head) && length(head) <= 18 && head ~ /^[a-z][a-z0-9-]*$/) {
          a = head
          body = substr(subj, colon + 2)
        }
      }
      if (body == "") next
      gsub(/\t/, " ", body)
      printf "%s\t%s\n", a, body
    }')

ORDER=$(printf '%s\n' "$ROWS" | cut -f1 | sort | uniq -c | sort -k1 -rn | awk '{print $2}')

NOTES="## What's Changed"$'\n\n'
tail_count=0
tail_body=""
while read -r area; do
  [ -n "$area" ] || continue
  body=$(printf '%s\n' "$ROWS" | awk -F'\t' -v a="$area" '$1 == a && $2 != "" { print "- " $2 }')
  [ -n "$body" ] || continue
  count=$(printf '%s\n' "$body" | wc -l | tr -d ' ')

  if [ "$area" = "other" ] || printf '%s' "$area" | grep -qE "$NOISE" || [ "$count" -lt "$MIN_SECTION" ]; then
    # an area name is only worth repeating when the subject lacked one
    if [ "$area" = "other" ]; then
      tail_body="${tail_body}${body}"$'\n'
    else
      tail_body="${tail_body}$(printf '%s\n' "$body" | sed -e "s/^- /- ${area}: /")"$'\n'
    fi
    tail_count=$((tail_count + count))
    continue
  fi

  # A trailing newline OUTSIDE the substitution: $(...) strips trailing
  # newlines, which glued `</details>` onto the next line.
  NOTES+="$(printf '<details><summary><b>%s</b> (%s)</summary>\n\n%s\n\n</details>' \
    "$(printf '%s' "$area" | sed -e 's/^./\U&/')" "$count" "$body")"$'\n\n'
done <<<"$ORDER"

if [ "$tail_count" -gt 0 ]; then
  NOTES+="$(printf '<details><summary><b>Housekeeping &amp; small changes</b> (%s)</summary>\n\n%s</details>' "$tail_count" "$tail_body")"$'\n\n'
fi

[ -n "$PREV_TAG" ] && NOTES+="**Full Changelog**: https://github.com/${REPO}/compare/${PREV_TAG}...${TIP}"$'\n'

if [ "$CHECK" = 1 ]; then
  # NOTE: the check runs on the UNESCAPED notes (below), so the coverage
  # assertions compare against the raw commit subjects.
  total=$(printf '%s\n' "$ROWS" | grep -c . || true)
  missing=0
  while IFS=$'\t' read -r _area subj; do
    [ -n "$subj" ] || continue
    # A herestring, not `printf | grep -q`: grep exits on the first hit, which
    # SIGPIPEs the producer, and `pipefail` then reports a MISS even when found.
    grep -qF -- "$subj" <<<"$NOTES" || {
      echo "MISSING: $subj" >&2
      missing=$((missing + 1))
    }
  done <<<"$ROWS"
  echo "subjects=${total} missing=${missing}"
  [ "$missing" -eq 0 ] || exit 1
else
  # Escape bare `@mentions` so GitHub cannot credit a stranger on the release
  # page. A subject like `mentions: quoted @path` became a literal `@path`, which
  # GitHub resolved to the user `path` — the v0.8.0 release therefore listed a
  # contributor nobody had heard of (mentions_count=1). Backticks render it as
  # code and kill the mention link. Done here, not in ROWS, so `--check` still
  # compares against the raw subjects.
  # Include a scoped-package `/pkg` tail: `@ai-sdk/openai` must be wrapped as a
  # whole, or the `/openai` half is left outside the backticks. A trailing `*`
  # (as in `@ai-sdk/*`) is part of the package glob, not the sentence.
  printf '%s' "$NOTES" | sed -e 's/@\([A-Za-z0-9][A-Za-z0-9._-]*\(\/[A-Za-z0-9._*-]*\)\{0,1\}\)/`@\1`/g'
fi
