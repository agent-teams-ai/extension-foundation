#!/bin/sh
# Prepare one isolated TEST app; this script does not install or run it.
set -eu
: "${EF_P41_APP:?set absolute fresh TEST app path}"
case "$EF_P41_APP" in /*) ;; *) echo 'p41-absolute-app-required' >&2; exit 1;; esac
here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
test -d "$EF_P41_APP/e2e"
for path in package.json pnpm-lock.yaml pnpm-workspace.yaml p41-history-field-102.test.ts p41-history-field-102-run.sh e2e/desktop-p41-server.ts e2e/installed-field-assertions.ts e2e/transport-gate.ts e2e/browser-delivery-observer.ts e2e/owner-storage-gate.ts; do
  if test -e "$EF_P41_APP/$path"; then echo 'p41-fresh-app-required' >&2; exit 1; fi
done
cp "$here/p41-browser-package.json" "$EF_P41_APP/package.json"
cp "$here/p41-browser-pnpm-lock.yaml" "$EF_P41_APP/pnpm-lock.yaml"
cp "$here/p41-browser-workspace.yaml" "$EF_P41_APP/pnpm-workspace.yaml"
cp "$here/p41-bob-browser.test.ts.template" "$EF_P41_APP/p41-history-field-102.test.ts"
cp "$here/p41-bob-browser-run.sh" "$EF_P41_APP/p41-history-field-102-run.sh"
cp "$here/desktop-i8b-server.ts" "$EF_P41_APP/e2e/desktop-p41-server.ts"
for name in installed-field-assertions.ts transport-gate.ts browser-delivery-observer.ts owner-storage-gate.ts; do
  cp "$here/p41-field-102-$name.template" "$EF_P41_APP/e2e/$name"
done
for part in package lock test run server; do
  patch --batch -p1 -d "$EF_P41_APP" < "$here/p41-field-102-$part.patch"
done
(cd "$EF_P41_APP" && sha256sum -c <<'SHA'
388cc3b06084a55f5750936cd39fa45458ffe0d96b532cb5f16f0e7765c8f191  package.json
c708d83cc95e94a8180fbd966786ac823b6564fc36645bac139908aedd2fbad9  pnpm-lock.yaml
1c0cec57da0f9645214293da45887e147c1d4dab3a0cc8b1373093ef4068dd19  p41-history-field-102.test.ts
9f312af4fcbcde28d4fa545c32cbba7c853e70c4c7449101e0fcc5784a31f648  p41-history-field-102-run.sh
ff09136c941a1303a88bb18858c01cef83153de928df18e32e87dbe14d418736  e2e/desktop-p41-server.ts
eb4ad2715bea5d4bd395df7524d53356f54cbcc13ef6ca72d4b070951ae0bb63  e2e/installed-field-assertions.ts
41e84d4bca3d24cea8e063139a91ed75f9d71aeaa1b7cd9ed5c52aa9affa31c5  e2e/transport-gate.ts
bfd1ba4df96751b4c1bb0f926221b5e962f1d8309c16ed982941c97d53a81cb6  e2e/browser-delivery-observer.ts
017bd3389e17a0e31ed3ec942dd34e9704efdc20c8f0856a310b8c84cdad1dda  e2e/owner-storage-gate.ts
SHA
)
