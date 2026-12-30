#!/usr/bin/env bash
# Build the archived web baseline only. No releases, desktop jobs or deployments.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
revision=76bc47658249049c8fe44fb45228d02b95c17968
work=$(mktemp -d)
git archive "$revision" .github/workflows/pages.yml release-assets 'office-v0117-*.txt' | tar -x -C "$work"
(
  cd "$work"
  # Reuse the pinned compilation commands. Keep historical release QA separate.
  sed -n '21,290s/^          //p;326,329s/^          //p' .github/workflows/pages.yml >build.sh
  grep -q 'apply-0213.py' build.sh
  bash -eo pipefail build.sh
)
npm ci --prefix libreoffice-lab --no-audit --no-fund
npm run build --prefix libreoffice-lab
python3 suite-030/build.py "$work/site/dist"
python3 suite-030/inventory.py "$work"
if [[ -n "${GITHUB_ENV:-}" ]]; then
  printf 'SUITE_PREVIOUS_DIST=%s/site/dist\n' "$work" >> "$GITHUB_ENV"
fi
