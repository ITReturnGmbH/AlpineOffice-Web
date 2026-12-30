#!/usr/bin/env bash
# Build the archived web baseline only. No releases, desktop jobs or deployments.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
revision=76bc47658249049c8fe44fb45228d02b95c17968
work=$(mktemp -d)
npm ci --prefix suite-030/pdf-deps --ignore-scripts --no-audit --no-fund
mkdir "$work/pdf-local-tools"
cp -R suite-030/pdf-deps/node_modules "$work/pdf-local-tools/"
git archive "$revision" .github/workflows/pages.yml release-assets 'office-v0117-*.txt' | tar -x -C "$work"
(
  cd "$work"
  # Reuse the pinned compilation commands. Keep historical release QA separate.
  sed -n '21,290s/^          //p;326,329s/^          //p' .github/workflows/pages.yml >build.sh
  grep -q 'apply-0213.py' build.sh
  # Both temporary builds use the locked tools. Never install the old
  # signature library or load the Node-only image-size 1.x dependency.
  test "$(grep -c '^npm install --prefix pdf-local-tools ' build.sh)" = 1
  sed -i '/^npm install --prefix pdf-local-tools /c test -x pdf-local-tools/node_modules/.bin/esbuild' build.sh
  bash -eo pipefail build.sh
)
npm ci --prefix libreoffice-lab --no-audit --no-fund
npm run build --prefix libreoffice-lab
python3 suite-030/build.py "$work/site/dist"
python3 suite-030/inventory.py "$work"
if [[ -n "${GITHUB_ENV:-}" ]]; then
  printf 'SUITE_PREVIOUS_DIST=%s/site/dist\n' "$work" >> "$GITHUB_ENV"
fi
