#!/usr/bin/env bash
# Env: GH_TOKEN (merge App token), REPO, HEAD_SHA, PR_URL, SENDER.
set -euo pipefail

gh api -X POST "repos/${REPO}/check-runs" \
  -f name=merge-approved -f head_sha="${HEAD_SHA}" -f status=completed -f conclusion=failure \
  -f "output[title]=Label automerge removed by @${SENDER}" -f "output[summary]=Approval of ${HEAD_SHA} withdrawn."
if [ "$(gh pr view "${PR_URL}" --json autoMergeRequest --jq '.autoMergeRequest != null')" = true ]; then
  gh pr merge --disable-auto "${PR_URL}"
fi
