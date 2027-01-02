import assert from "node:assert/strict";
import type { Installation } from "./install.ts";

/** Exact Kit-produced archive identity for the repository-owned Desk page. */
export function trustedDeskArchiveView(installed: Installation) {
  assert.ok(installed.desktop !== undefined, "the installed desktop fixture is required");
  const matches = installed.desktop.plugins.filter(plugin => plugin.id === "hana/desk");
  assert.equal(matches.length, 1, "one trusted Desk archive is required");
  const plugin = matches[0];
  assert.ok(plugin !== undefined);
  assert.equal(plugin.manifest.id, "hana/desk");
  const contributions = plugin.manifest.contributes.filter(item => item.id === "hana/desk/page");
  assert.equal(contributions.length, 1, "one Desk page contribution is required");
  const contribution = contributions[0];
  assert.ok(contribution !== undefined && contribution.views !== undefined);
  assert.equal(contribution.views.length, 1, "the fixture has one page view");
  const view = contribution.views[0];
  assert.ok(view !== undefined && view.web.endsWith(".web.js"));
  const files = plugin.manifest.files.filter(file => file.path === view.web && file.purpose === "view");
  assert.equal(files.length, 1, "the generated web module must be declared in the archive manifest");
  const web = files[0];
  assert.ok(web !== undefined && web.size > 0 && /^sha256:[0-9a-f]{64}$/u.test(web.digest));
  assert.match(plugin.digest, /^sha256:[0-9a-f]{64}$/u);
  // buildPlugins obtains this parsed manifest and digest from the actual retained
  // Kit archive; the Host still verifies the selected file when it reads it.
  return { archive: plugin.archive, packageDigest: plugin.digest, contribution: contribution.id,
    target: contribution.target, view: 0, webPath: web.path, webDigest: web.digest, webSize: web.size } as const;
}
