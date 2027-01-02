# Focused TEST custody owner

This is a separate per-attachment TEST candidate. It does not change the recorded Bob→Carol witness or its retained-copy result. It accounts for an app-owned detached asset copy, bounded response serialization/transport custody, and a separate browser-context reservation. It reserves before serialization, refuses allocations over budget, fences new admission on close, and leaves uncertain writes or unretired browser ownership as debt. It does not measure JavaScript garbage collection, operating-system buffers, actual browser memory, or plugin-realm destruction.

On 2027-01-01, one Linux run passed 2/2 using Node 26.12.1, the existing pinned Playwright 1.65.1 dependency closure and Firefox 159.0 revision 1572. The Firefox executable SHA-256 was `e6310be5c0676269cd7361da247d52687fd2ea5c0edd739d201525350e7859f1`; this checks the executable, not the complete browser distribution. A real local Node HTTP response completed and the trusted runner awaited `BrowserContext.close()` before retiring the separate logical browser reservation. A second, synthetic held writer verified refusal and retained uncertain-write debt. This is not an installed Bob→Carol, renderer isolation, GC, or physical-memory witness.

Exact materialized files:

- `p42-custody.ts`: `2287afb33dc8703e4b6ef9be2dc4fb9c31ce7aa7f6a14cbcda356489e7050301`
- `p42-custody.test.ts`: `6d781f90e17516062d3f73d2524f7a9778d58f17278b599c8a01bfbe379108ba`
- Log: `/srv/workers/adhoc/iliya/ef-nested-fb793688-20270101/p42-custody-focused.log`, SHA-256 `0b6e7d0fee1022f2fdfecf8a96cc74efa65236124a8cd8b140eefca8a9b244d9`.

To repeat in an explicitly owned Linux TEST staging directory, copy the two adjacent templates there without their `.template` suffix, supply a private, verified Playwright dependency closure, set `PLAYWRIGHT_BROWSERS_PATH` to the verified Firefox distribution and `TMPDIR` to owned scratch, and run `node --test --test-concurrency=1 p42-custody.test.ts`. The retained recorded run used `/srv/workers/adhoc/iliya/ef-nested-fb793688-20270101/custody-stage` and its read-only `node_modules` link to the existing EF gate install. Never treat a plugin message or an arbitrary socket close as a browser-context retirement signal.
