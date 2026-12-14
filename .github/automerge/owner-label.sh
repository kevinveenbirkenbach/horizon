#!/usr/bin/env bash
# Env: GH_TOKEN, REPO, NUMBER, HEAD_SHA, SENDER, DEFAULT_BRANCH.
# Exit 0 only when SENDER is listed for "*" in the checked-out .github/CODEOWNERS and the live
# pull request is still open, against DEFAULT_BRANCH, labelled automerge and at HEAD_SHA.
set -euo pipefail

awk -v owner="@${SENDER}" '$1 == "*" { for (i = 2; i <= NF; i++) if ($i == owner) found = 1 } END { exit !found }' .github/CODEOWNERS

live=$(gh api "repos/${REPO}/pulls/${NUMBER}" --jq '[.state, .head.sha, .base.ref, (any(.labels[]; .name == "automerge") | tostring)] | join(" ")')
test "$live" = "open ${HEAD_SHA} ${DEFAULT_BRANCH} true"
