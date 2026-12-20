;; Public title-rule starter. Add your own policy; current result always fits.
;; ABI: 264-byte input = u64LE UTF-8 byte length + 256 zero-padded bytes.
;; Output: exactly eight bytes, u64LE 0=fits or 1=remark. Nonzero return=error.
(module
 (import "extism:host/env" "input_length" (func $length (result i64)))
 (import "extism:host/env" "input_load_u64" (func $load (param i64) (result i64)))
 (import "extism:host/env" "alloc" (func $alloc (param i64) (result i64)))
 (import "extism:host/env" "store_u64" (func $store (param i64 i64)))
 (import "extism:host/env" "output_set" (func $output (param i64 i64)))
 (func (export "title_check_v1") (result i32)
  (local $out i64)
  (if (i64.ne (call $length) (i64.const 264)) (then (return (i32.const 1))))
  (if (i64.gt_u (call $load (i64.const 0)) (i64.const 256)) (then (return (i32.const 1))))
  (local.set $out (call $alloc (i64.const 8)))
  (call $store (local.get $out) (i64.const 0))
  (call $output (local.get $out) (i64.const 8))
  (i32.const 0)))
