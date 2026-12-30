---
id: architecture.generated-contract-migration
type: architecture
status: proposed
owner: architecture
summary: Migrates plugin authors to verified owner references and safe public settings types.
related:
  - ADR-0031
  - ADR-0030
---

# Generated contract migration

## Scope

This guide describes the proposed transition in [ADR-0031](../decisions/0031-verified-owner-references-in-generated-contracts.md).
It applies to a reviewed author project and its generated contract packages. It does not authorize a release,
change an accepted archive, or grant permissions in a Host. Existing package consumers migrate with the compatible
Core and Kit cohort; a Host continues to enforce its own admission, permissions, object policy and settings.

## Rebuild the producer

1. Identify every opened operation whose `uses` refers to another definition. Import that definition from its
   owner's supported public package export; keep the actual binding and any limit in the original declaration.
   For a dependency on another operation of the same plugin, use its exported local descriptor.
2. Declare the owner packages in the author project and install the reviewed versions. Supported semver
   declarations must match the installed artifacts. An explicit top-level `file:` archive may identify a local
   package; unresolved workspace links, aliases and unsupported owner dependency graphs do not become trusted pins.
   Each owner must declare its own dependencies. Review the whole resolved closure, not just the direct version.
3. Review the project, its tools and dependencies before running `extension-kit check --trust-project`. Correct
   unresolved, ambiguous, changed or unsupported references; do not replace them with hand-written schemas or
   untyped placeholders. `--trust-project` deliberately permits the reviewed project to execute during the probe.
4. Run `extension-kit pack --trust-project --out dist` and retain the resulting plugin archive and contract SDK.
   If bytes change, give the new artifact an appropriate new version; never replace a different archive under the
   same version. The generated SDK uses the owner's public exports, so its consumer must be able to resolve the
   compatible pinned owner artifacts.

An older archive whose opened operation has uses but lacks the verified references cannot generate the new typed
SDK. Repack it from the producer's reviewed source with the current Kit. If that source or its owners are not
available, keep the historical archive and treat migration as blocked; no compatibility shim reconstructs it.

## Settings used by an opened operation

Fields remain private by default. In the owner's existing `defineSettings` declaration, opt in only the field
types a consumer needs using `publicType: true`. Supported fields retain their exact safe structural type; a
secret exposes a `Secret` marker. Defaults, values, labels, endpoints and value-bearing annotations are not part
of the public SDK or its recorded generation input. The plugin-internal manifest still contains the original
settings needed by the Host. If a type cannot be projected without exposing values or changing its meaning, Kit
fails with a diagnostic: revise the public contract or keep the operation private instead of widening it.

## Update the consumer

1. Review and install the referenced owner packages and their declared dependencies at the verified versions.
2. Run `extension-kit use <producer-plugin-archive.tgz> --trust-project`. For a managed local dependency this
   verifies the installed owners and selected public exports before writing the SDK and its `source.json` input.
   Review both; the input records provenance but does not authenticate the producer.
3. Install the updated dependency and run `extension-kit check --trust-project`. Missing or changed owner bytes,
   package closure or managed inputs require an explicit repair and recheck; drift checks do not fetch packages or
   execute the owner. Repack downstream producers when their own generated contract inputs change.

The exact commands and an extension example are in the [Kit author guide](../../packages/kit/README.md). A local
check or repack is not proof of installed Host behavior, application adoption or a public release.
