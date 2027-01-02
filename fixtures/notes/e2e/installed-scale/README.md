# Synthetic installed-plugin scale TEST

This opt-in fixture creates independently named synthetic plugins with the installed Kit and measures one Notes Host. Every author uses a unique public operation and handler; the Host previews and installs each actual archive, checks each declared executable via its real `PluginFiles.read`, requires all plugin instances to be `running`, invokes each operation and checks the unique answer, then closes the owning application and requires a complete, settled, debt-free report. No mock loader or automatic production gate is used.

The default author count is 3. The separate runner fixes the opt-in count at 200. Both are synthetic tests of one in-process Host, not signed-catalog, hostile isolation, multi-process plugin isolation, a p95 benchmark, full P4.3d or production qualification. The measured Host interval is not the Kit packaging interval. The Host close report is an aggregate; it is not an independent native-resource trace for every plugin. The checked-in files contain no test archives, generated binaries or runtime output.

## Inputs and preparation

Use Node 26.12.1 and pnpm 11.20.0. Supply an isolated, writable, owner-only scratch on one filesystem, a previously frozen/offline installed author and separate installed synthetic Notes consumer, and the exact reviewed archive and lock closure. The retained test used Core SHA-256 `a99fbe08eeb56fd74955dd6f4d5a7308173f94b0b7d5ca4f18485128bf9f7114`, Host `d44a0815664d570cf12f46d0426e7005e68c269fc94655f79a9ded63ca1abaa0`, Kit `321847fb3d85fc2f36720af0f61acb9653ef2e9a03fa1c5060760b55aeea72ef`; author lock `22f4d01267a04c4b7447ca05f1ec548f5c5e902bd30534a9f5df528525df64c4`, Notes lock `b01aa3bf73bf65f343c7a905e6ede682f9f7d8694d89624f2457c079d879f130`. The three-plugin and 200-plugin tests used a copy of an earlier installed Notes consumer, not a new consumer install; verify package provenance and all installed bytes when recreating it.

The shell template reproduces that prepared layout, not general setup. `EF_SCALE_ROOT` names the owner-only `scale-smoke` parent, with `author/`, `app/`, `data/`, `output/` and read-only `../archives/`; the Notes source reference is `../hana-received/ef-hana-a3-2f477/fixtures/notes/src`, from EF commit `2f477a01278e617dc2e686ca0cf78ab410f36861`, tree `c91a4000362e7ca2bfb6e045ccd911be622b6a93`. Place the original three `.template` files in a private input directory with the `.template` suffix removed. Do not run from a real consumer, use the other process's state, or rewrite the published archive. If the pre-existing layout or package closure is absent, prepare and independently review a new recipe instead of silently changing inputs.

With a free test slot, check host identity, CPU activity, free space, RAM and swap. Choose `EF_SCALE_MIN_MEM_KIB` using the actual environment; the runner enforces at least 4 GiB available RAM and 3,000,000 KiB free on its single writable volume, but neither is a peak-resource guarantee. For an explicit 200-plugin run, set absolute paths and a reviewed Node on `PATH`:

```sh
EF_SCALE_RUN_200=1 \
EF_SCALE_ROOT=/absolute/private/scale-smoke \
EF_SCALE_INPUT_SOURCE=/absolute/private/reviewed-input \
EF_SCALE_MIN_MEM_KIB=16777216 \
sh /absolute/private/reviewed-input/run-200.sh
```

The runner checks fixture/lock hashes and archive-to-installed bytes, writes per-item author/Host logs and retains the output and data. The Node processes have bounded budgets and per-item free-space checks. On an unresolved startup, pending admitted work or incomplete close, the TEST retains its owner and process: inspect the original run and do not kill it, delete its data or start a duplicate. The fixed output names also intentionally refuse a second invocation in the same scratch. The historical run used separate progress, result, exit and transcript evidence; obtain the original handle and inspect its exit before making a new attempt.

One retained Node 26.12.1 run passed 1/1 with 200 unique archives, 200 running installations before the first call, 200 unique successful calls and a complete, settled Host close. Its Host log SHA-256 is `e595055abdbff20a7f4af71a42d308378c31aae0d5a273e549cc7e1a77ea5e96` and its input manifest SHA-256 is `fcfb8ba761386ba42996dd809432488008da38795b624baeeff23d709e12af74`. This is evidence for that retained installed closure; the prerequisites above are required to reproduce it.

## Formal 1,000-package profile run

`run-1000.sh` is the separate formal-scale recipe. It runs ten author shards of 100 packages in parallel with `EF_SCALE_PROFILES=1`, merges the ten manifests into one 1,000-entry manifest, then runs the same Host test with `EF_SCALE_PROFILES=1`:

- 200 `connected` packages also add a `host/commands` contribution (a browser-facing place item list);
- 50 `scheduled` packages also add a `host/schedule` contribution (`every: '1h'`, never fired during measurement);
- 50 `active` packages are invoked once each before measurement;
- 1,000 packages are installed and must all be `running`.

The test records the place-ready list size in bytes, the added RSS, and after one warm-up round measures ten rounds of the place list (`area.items('host/commands')`), one call, and one `disable` plus one `enable` of a plain package; medians and worst values are written to the log. The checks are on the medians: place ready list ≤ 100 ms, `disable` ≤ 1 s and `enable` ≤ 1 s, and the first page message must stay below 1 MB. The recipe is a one-process synthetic Host run: it does not measure the added application start time, a fan-out update affecting 100 dependants, a failed-plugin isolation row, or a browser page. The 200-installed result above, the 1,000-node graph result and this 1,000-installed profile run are three separate results and are not merged into one claim.

The Host keeps at most 256 ephemeral review records (`review-capacity`), each valid for 300 s (the `preview` records are not removed by an accepted `install`). A 1,000-package public preview+install therefore cannot run back to back: the first attempt failed at package 256 with `review-capacity`. The recipe waits 305 s after every 250 installs so the issued previews expire before the next ones are created.

One retained Node 26.12.1 run on Hetzner (`workers-fsn1-01`, i5-13500 20 threads, 62 GiB RAM) passed with the Host `d44a0815…` 0.2.0 archive (2,320 installed files equal to it) and Core `a99fbe08…`: 1,000 installed and `running`, 200 connected place items, 50 scheduled, 50 active calls, first place message 29,401 B, place ready list median 0.28 ms (worst 0.32), call median 3.0 ms, `disable` median 794 ms (worst 873), `enable` median 701 ms (worst 1,111), added RSS ≈ 3.4 GiB. Host log SHA-256 `218cd1dde1b1a20bec49b94aae2b9ceee168c592fefca5a6b5f4a1b9d05a060a`, merged manifest SHA-256 `51ce205cfe7e0e5e0c54d40ca98aea899d9d9c304fe0d989fc2ac2679d6a1fb0`. This measurement is on the d44 Host build; the post-#180 candidate archive was not remeasured.

The templates changed with this recipe (the `author.mjs` and `host.test.mjs` pins in `run-200.sh` were updated). The earlier 200 result remains attached to the earlier template bytes and is not re-claimed for the new ones.

## Remaining scale profiles (start with no plugin invoked, fan-out update)

`profiles.test.mjs` measures the two other rows of the scale budget on their own run, so the 1,000-install result stays separate: it opens an empty application as the baseline, installs the same 1,000-package catalogue with the same 305 s pacing, closes and starts again to time the catalogue start and added memory with no plugin invoked, then installs one target plugin plus 100 dependant plugins that contribute `check` to its operation and measures one update of the target that fans out to all 100.

`author-fanout.mjs` builds those inputs: a shared contract package (`@scale/fanout-contract` written into the author installation's `node_modules`), the target `scale/fanout-target` 1.0.0 and 2.0.0 whose operation `scale/fanout-target/ping` allows `handle` and `check`, and 100 dependants `scale/fanout-d000…d099` that import the contract and declare `fanPing.check('rule', …)`. It is run with `EF_FANOUT_AUTHOR`, `EF_FANOUT_OUTPUT` and `EF_FANOUT_DEPENDANTS=100`.

The failed-plugin archive is `scale/broken` from `author-fanout.mjs` with `EF_FANOUT_BROKEN=1`: a plugin whose `host/schedule` contribution declares `every: '0m'`. Kit accepts that interval (`${number}m`), and the Host's own interval reader needs a non-zero count, so `install` is `selected` and the Host marks the row `failed` (the plugin module itself imports cleanly — an import-throwing module is refused by the Kit packer). `profiles.test.mjs` takes it through `EF_BROKEN_ARCHIVE` and requires the other 1,000 to stay `running` and answer a call.

One retained Node 26.12.1 run passed 1/1 on the published 0.3.0 Host and Core (`a9b6ca3d…`/`3e29fae4…`, Notes app lock `a8b4728f…`, 1,000-package manifest `220860e3…`, fanout manifest `730a193e…`), log `e37db3cb…`:

| Measure | Observed | Budget |
| --- | ---: | ---: |
| empty-app open / list baseline | 76.1 ms / 0.6 ms | — |
| re-open with the 1,000 installed (no plugin invoked) | 1,458.9 ms open, +271.5 ms list | — |
| added start time | 1,382.9 ms | 2 s ✔ |
| added memory after that start | 2,679,444 KiB ≈ 2.56 GiB | 150 MB (no plugin running) — the 1,000 plugins were running |
| one failed plugin | `install` `selected`, row `scale/broken` `failed` (`because.reason` `failed`), 1,000 others `running` and a call answered | other 999 work ✔ |
| preview of the target update | 676.2 ms | 1 s ✔ |
| update of the target, 100 dependants re-admitted | 2,783.2 ms | 1 s — recorded finding, budget not tuned |
| dependants running after the update | 100/100 (`checks` 0 → 2) | — |
| `relations().impact('scale/fanout-target')` | 0 items (check dependants are not reported as "who stops") | — |

An earlier run of the same fixture without the failed-plugin archive is kept as `ce6a47a0…`: added start 1,406.3 ms, added memory 2.86 GiB, preview 630.3 ms, update 2,829.3 ms.

A 1,000-install run on the same published 0.3.0 bytes also passed 1/1 (log `b7ab6ab0…`): 1,000 installed and `running`, 200 connected, 50 scheduled, 50 active, first place message 29,401 B, place ready list median 0.302 ms (worst 0.430), call 3.202 ms, `disable` median 872.0 ms (worst 1,152.8), `enable` median 722.3 ms (worst 1,099.7), added RSS 3,032,044 KiB at measurement / 3,139,884 KiB at close. A browser page render of the installed place is still pending: the fixture has no page harness (the W1 browser page fixture is tied to one plugin view, not to the `host/commands` place).
