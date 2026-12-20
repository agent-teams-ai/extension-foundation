# Published schema-2 reader

`core-0.1.0.tgz` is the unchanged npm artifact for
`@extension-foundation/core@0.1.0`, retrieved 2026-12-20 from
https://registry.npmjs.org/@extension-foundation/core/-/core-0.1.0.tgz.
The download was verified against the registry version metadata's integrity:
`sha512-C/pfr3mmXdWwAsTRSwkwZdRXwD+rBh3Am4sjSXG8LwhJNgn+aCARb8DJT7TpDiNDJ7eErRBITH+3djXLgB7g8g==`.
SHA256: `de82b924a1ef6fb5909023d556adc1d10c79132c3744b801a38e7a4c7f5be815`.

The packed-core qualification installs these exact bytes as an independent old
reader alongside the new archive. It replays literal schema-2 bytes and current
author-helper bytes through both readers, including invalid payload rejection.
The old matcher export in this historical artifact is evidence, not an active API.
