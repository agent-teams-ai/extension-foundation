# Incompatible owner contract TEST (P4.3b step 5)

Synthetic Workspace pair witness for one installed Bob archive whose tab contribution needs
`test/projects.readHistory` while the application offers the same capability ID with another
output contract. It runs the ordinary Workspace Host, restart and recovery cycle. It is a TEST
witness, not a production adapter or a fresh installation recipe.

## Sources and pins

Materialize these templates outside the repository, in the prepared TEST application and
owner directories:

| Template SHA-256 | Materialized file |
| --- | --- |
| `0cb19d26abe5d686b08612781f3978194f60c2b20e3d024d36accd11d6f0e60a` | `paired-child-incompatible.ts.fixture` → `<workspace-app>/paired-child.ts` |
| `d6d7271a3dfdc7cd98cd63cd3235bf66ed92b3f0961793eab7c8d173384a4e46` | `workspace-paired-owner-incompatible.ts.fixture` → `<repo>/tests/qualification/artifact/workspace-paired-owner.ts` |
| `a00c67972c7981530d4e7c2e9340059e75907735daf0d417a66d1a2558b97366` | `p43-supervisor-incompatible-cycle.mjs.template` → `<run>/p43-supervisor.mjs` |

Fixed inputs from the same prepared synthetic Workspace parent as the `p43-paired.md` fixture:

- Bob archive `d808924ee5c3af8d5a70acdc40317a9da11948aa79cb709eeaed42ee0b14b750`;
- Acme archive `0f86a8a2eb5777dd639269ee424e9701d2a54ff183e14268789fe6e9dbcc8453`;
- Carol archive `db59d5264296b68e9a7d1a0daf483571c6d656459991f2de1972edf2adddbe19`;
- Host archive from this branch built with `12db715e8c153a4a0757160138bbfbe65a8a367f00160e4f23a841b4cbb1f52e`;
- Notes owner `b991fe3916fb88df6f53a4d18c1134b8dd1984f6821bd70bf9458634a7744891`.

## Expected behavior

ADR-0025 point 5: a missing or incompatible capability turns off the dependent contribution,
not the plugin. The installed Bob plugin stays `running`: `bob/history/refresh` has no needs and
remains active, while `bob/history/tab` is withheld. On the same place and generation, the
independent `acme/projects/overview` contribution stays published. Opening the withheld
contribution on the ordinary public route is refused with `unavailable` before a working
context exists. The grant IDs and stored task rows do not change. A later compatible generation
keeps the same grants and data and performs a fresh successful `readHistory` call; old view
links from an earlier process are not revived.

The observed counter contract is: positive control through a real compatible view call shows
`effectCalls` and `gmReads` increasing (`3 0 3 0` in the recorded run), while the refusal path
keeps `effectCalls`, `wrongCalls`, `gmReads` and `writes` at `0 0 0 0`.

## Recorded run

Run on the Hetzner worker from `/tmp/oljda21/run1` with `P43_TEST_ONLY=1`,
`P43_WORKSPACE_RESTART=1`, the prepared `notes-app` and `workspace-app`, the archive and script
hashes above, and `P43_SCRATCH_PARENT=<run>/pair-runs`. The successful evidence root was
`/tmp/oljda21/run1/pair-runs/ef-p43-two-process-4UoO9H`; its receipt SHA-256 is
`9067b825b47bbcf7597bb44cbb4b4375a1542d21989e25ab89508bbf5d342b2a`. The previous negative result
on the older Host archive remains attached to that older archive and was not rewritten.
