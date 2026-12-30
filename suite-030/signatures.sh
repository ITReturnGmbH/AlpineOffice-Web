#!/usr/bin/env bash
# Synthetic files and ephemeral test keys only. No user inputs or uploads.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
root=$PWD
work=$(mktemp -d)
export NODE_PATH="$root/suite-030/pdf-deps/node_modules:$root/office-modules-lab/node_modules"
# In 0.3 the ribbon is a keyboard toolbar. Only adapt that named locator
# in the temporary legacy script. Keep the suite navigation and all checks.
git show 76bc47658249049c8fe44fb45228d02b95c17968:release-assets/qa-pdf-0209.cjs |
  sed -e "s/getByRole('navigation',{name:'Menüband'})/getByRole('toolbar',{name:'Menüband'})/g" \
      -e 's/Vorschau 0\.2\.9/Vorschau 0.3.0-alpha.1/g' > "$work/qa.cjs"
cd "$work"
QA_ONLY='ignatur' node qa.cjs "$root/suite-030/dist"
node -e 'const r=require("./qa-results/report.json"); if(r.length<2||!r.every(t=>t.state==="PASS"))process.exit(1)'
