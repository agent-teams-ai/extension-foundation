# Independent author installed Notes TEST

One headless run passed 2027-01-01 on verified workers-fsn1-01. This is a synthetic TEST, not renderer, independent view, cross-Host or production qualification. The independent author used the public Core/Kit and published owner SDK declarations, not implementation sources. Its `check` and `pack` succeeded. The archive was not modified after packing.

## Reviewed test source and observed outcome

`independent-author.integration.ts.template` (materialized as `installed-author.test.ts`) SHA-256 `1d767cb6364999296d23e271b416997e095ea6d4f3f6e8fc75d16843c0a225a3`; scoped source GO from host_integration. TS 7.0.2 with @types/node 24.13.3 passed. An independent fake-process exit-3 probe tested test-runner failure handling only, not application behavior.

Real clean installed Notes CLI and Host: Overview/History and Base; preview and install author archive; Overview/Journal and exactly one `[Journal] Task` durable entry; p2 denied/after-grant under a p1-only grant and no write; invalid input refused without write; disable independent plugin restored History and the ordinary `After` action; close complete and settled, no debts. User-visible rendering, independent view execution and P4.3 remain pending.

## Inputs

Archive SHA-256, not manifest digest:

- Journal `8d9297cee3466bf37da63a4b3077065a0c513096f94059005d2ee58844f28b5b`; Kit manifest digest `71ef03b20450f3b0f368d50232d33a2336a1dea7e43296656ccea784e930f067`.
- Acme Projects 1.0.1 `7f7183b07f858b87acc461bbd2f5393d8df5bc61c936b89f8f2daf27447878b0`; owner SDK `c363725af7137306ea60f2420cdd4ecc146e24a433158a046296593045c42a78`.
- Bob History 1.0.0 `d808924ee5c3af8d5a70acdc40317a9da11948aa79cb709eeaed42ee0b14b750`; owner SDK `3c2865b9b40aceeb708eee2bf7970f8a3b7334981245ea2313c5f8b730e3330c`.
- Notes SDK `6905780925da3b33a5bf72ca7d46abc22fd4e3368447eb888f3e7044ea169677`; Host 5e81716b `d44a0815664d570cf12f46d0426e7005e68c269fc94655f79a9ded63ca1abaa0`; Core `a99fbe08eeb56fd74955dd6f4d5a7308173f94b0b7d5ca4f18485128bf9f7114`.
- GM source `81093164c9743604c1a54bf3414bdb446d23f951`; Node projections core `28af90220718db68f400362dfb081302631803ea37401ebf0c8e1d61326ff63f`, assembly `bd57876e0db36776306764bad83717f615f0c1d2ac81ac6f8c3c1a008f228ede`, resources `aab43a315247050ac2315913bdbcbce6304196265b940d367d86042810266a7b`. History SDK `ca55159b573494597bd591575fcab2369de8758426d149630849da0c9db2c9f2`.

Public Kit `generateContract` regenerated and byte-compared all four contract files from each Acme/Bob plugin manifest against its corresponding owner SDK. The author's original SDK inputs, source, lock and archive live under `/Volumes/Transcend/ef-independent-author-lFaYMt`. The installed TEST Host/Core differ in archive identity from authoring Core; this run demonstrates this particular Host admitted and executed the selected archives, not general interoperability.

## Reproduce

Use an isolated synthetic Notes TEST app, Node 26.12.1, pnpm 11.20.0, exact verified inputs and an offline private store. Materialize `fixtures/notes/src` from EF commit `250e8154f763a43eafa1d1eda7f3520228ff7386`, verified tree `1937b02ff083dd8b65ecfe87ddb44ba0d9580c65`, in `app/src`. Use `fixtures/notes/e2e/c33-package.json` as `app/package.json`, `c33-workspace.yaml` as `app/pnpm-workspace.yaml`, `c33-pnpm-lock.yaml` as the starting lock, and the existing `@mikro-orm/core` patch. Add the workspace override `@notes/app-contract: file:../input/notes-sdk.tgz`, then derive the lock offline with pnpm 11.20.0 against the exact input archives; hashes respectively `9db92a0ebe938cfe3666d0a06ce8d0f6656fb14a4650e991571de1aff5df92fc`, `d82d868b40887148cfbc036699aa933c438862650ae9f634b3bfc71c417c58bd`, `2f1a4a0724e7876f069709e1a4a2eed13c411969bfeb206552c7fb4fe9bbc698`. Patch `@mikro-orm/core` is SHA `2c757bc6d362bbd8a83bd698f234f2e61db8f8ef35ea72aec7148b135f7078e9`. Offline frozen install used `--ignore-scripts --ignore-pnpmfile --strict-peer-dependencies`.

Set `EF_AUTHOR_NOTES_APP` to the installed synthetic app, `EF_AUTHOR_DATA_PARENT` to an owned absolute TEST directory, `EF_AUTHOR_ACME`, `EF_AUTHOR_BOB`, `EF_AUTHOR_JOURNAL` to the exact three archives, and `TMPDIR` to owned scratch. Copy `fixtures/notes/e2e/independent-author.integration.ts.template` to `installed-author.test.ts` in the owned TEST staging directory, then run `node --test installed-author.test.ts`. The template is deliberately not part of the default Notes test glob because these immutable external inputs are required. The test validates all three archive hashes before starting Notes. Preserve its data, replies, log and process result; do not silently retry an uncertain run.

Raw run and staged inputs remain on workers-fsn1-01 under `/srv/workers/adhoc/iliya/ef-author-replay-1gzG1221/`. `run.log` SHA `364255ac6be90433982eb2c8051076f0193b19b50d3fcfc9e869526fdb6c378e`, `run.exit` SHA `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` (exit 0), data `data/ef-author-replay-cJMBoy/`, `replies.jsonl` SHA `f3d46b4df6962a7542a22978cb485bb27ca9a34b3c939326c8ceabb1967d7868`. No additional run or publication is implied.
