(module
  (import "extism:host/env" "input_length" (func $input_length (result i64)))
  (import "extism:host/env" "input_load_u64" (func $input_load_u64 (param i64) (result i64)))
  (import "extism:host/env" "alloc" (func $alloc (param i64) (result i64)))
  (import "extism:host/env" "store_u64" (func $store_u64 (param i64 i64)))
  (import "extism:host/env" "output_set" (func $output_set (param i64 i64)))
  (func (export "sum_u32_v1") (result i32)
    (local $packed i64) (local $output i64) (local $remaining i32)
    ;; Finite 2,000,000-iteration work exceeds the ordinary 5,000,000 fuel.
    (local.set $remaining (i32.const 2000000))
    (loop $again
      (local.set $remaining (i32.sub (local.get $remaining) (i32.const 1)))
      (br_if $again (local.get $remaining)))
    (if (i64.ne (call $input_length) (i64.const 8)) (then (return (i32.const 1))))
    (local.set $packed (call $input_load_u64 (i64.const 0)))
    (local.set $output (call $alloc (i64.const 8)))
    (if (i64.eqz (local.get $output)) (then (return (i32.const 2))))
    (call $store_u64 (local.get $output)
      (i64.add
        (i64.and (local.get $packed) (i64.const 4294967295))
        (i64.shr_u (local.get $packed) (i64.const 32))))
    (call $output_set (local.get $output) (i64.const 8))
    (i32.const 0))
)
