/** Three actual guest roles under one closed TEST title ABI. Each is independently compiled and signed. */
export const reviewTitleWat = `(module
 (import "extism:host/env" "input_length" (func $length (result i64)))
 (import "extism:host/env" "input_load_u64" (func $load (param i64) (result i64)))
 (import "extism:host/env" "alloc" (func $alloc (param i64) (result i64)))
 (import "extism:host/env" "store_u64" (func $store (param i64 i64)))
 (import "extism:host/env" "output_set" (func $output (param i64 i64)))
 ;; Host frame: u64LE UTF-8 length, then 256 zero-padded bytes.
 (func $byte (param $index i64) (result i64)
  (i64.and
   (i64.shr_u
    (call $load (i64.add (i64.const 8) (i64.and (local.get $index) (i64.const -8))))
    (i64.mul (i64.and (local.get $index) (i64.const 7)) (i64.const 8)))
   (i64.const 255)))
 (func (export "title_check_v1") (result i32)
  (local $len i64) (local $result i64) (local $out i64)
  (if (i64.ne (call $length) (i64.const 264)) (then (return (i32.const 1))))
  (local.set $len (call $load (i64.const 0)))
  (if (i64.gt_u (local.get $len) (i64.const 256)) (then (return (i32.const 1))))
  ;; Review owns input validation: empty titles are a finding.
  (if (i64.eqz (local.get $len)) (then (local.set $result (i64.const 1))))
  (local.set $out (call $alloc (i64.const 8)))
  (call $store (local.get $out) (local.get $result))
  (call $output (local.get $out) (i64.const 8))
  (i32.const 0)))
`;
export const headingTitleWat = `(module
 (import "extism:host/env" "input_length" (func $length (result i64)))
 (import "extism:host/env" "input_load_u64" (func $load (param i64) (result i64)))
 (import "extism:host/env" "alloc" (func $alloc (param i64) (result i64)))
 (import "extism:host/env" "store_u64" (func $store (param i64 i64)))
 (import "extism:host/env" "output_set" (func $output (param i64 i64)))
 ;; Host frame: u64LE UTF-8 length, then 256 zero-padded bytes.
 (func $byte (param $index i64) (result i64)
  (i64.and
   (i64.shr_u
    (call $load (i64.add (i64.const 8) (i64.and (local.get $index) (i64.const -8))))
    (i64.mul (i64.and (local.get $index) (i64.const 7)) (i64.const 8)))
   (i64.const 255)))
 (func (export "title_check_v1") (result i32)
  (local $len i64) (local $result i64) (local $out i64)
  (if (i64.ne (call $length) (i64.const 264)) (then (return (i32.const 1))))
  (local.set $len (call $load (i64.const 0)))
  (if (i64.gt_u (local.get $len) (i64.const 256)) (then (return (i32.const 1))))
  ;; Heading owns applicability: 1 requests the contributed BUG rules.
  (if (i32.and (i64.ge_u (local.get $len) (i64.const 5))
      (i64.eq (i64.and (call $load (i64.const 8)) (i64.const 1099511627775)) (i64.const 400628728411)))
   (then (local.set $result (i64.const 1))))
  (local.set $out (call $alloc (i64.const 8)))
  (call $store (local.get $out) (local.get $result))
  (call $output (local.get $out) (i64.const 8))
  (i32.const 0)))
`;
export const thirdTitleWat = `(module
 (import "extism:host/env" "input_length" (func $length (result i64)))
 (import "extism:host/env" "input_load_u64" (func $load (param i64) (result i64)))
 (import "extism:host/env" "alloc" (func $alloc (param i64) (result i64)))
 (import "extism:host/env" "store_u64" (func $store (param i64 i64)))
 (import "extism:host/env" "output_set" (func $output (param i64 i64)))
 ;; Host frame: u64LE UTF-8 length, then 256 zero-padded bytes.
 (func $byte (param $index i64) (result i64)
  (i64.and
   (i64.shr_u
    (call $load (i64.add (i64.const 8) (i64.and (local.get $index) (i64.const -8))))
    (i64.mul (i64.and (local.get $index) (i64.const 7)) (i64.const 8)))
   (i64.const 255)))
 ;; Author policy: BUG titles need a nonempty parenthesized scope immediately
 ;; after the separating space. Other titles pass. Result 0 fits, 1 remark.
 (func (export "title_check_v1") (result i32)
  (local $len i64) (local $result i64) (local $p i64) (local $out i64)
  (if (i64.ne (call $length) (i64.const 264)) (then (return (i32.const 1))))
  (local.set $len (call $load (i64.const 0)))
  (if (i64.gt_u (local.get $len) (i64.const 256)) (then (return (i32.const 1))))
  (if (i32.and (i64.ge_u (local.get $len) (i64.const 5))
      (i64.eq (i64.and (call $load (i64.const 8)) (i64.const 1099511627775))
              (i64.const 400628728411)))
   (then
    (local.set $result (i64.const 1))
    (if (i32.and (i64.gt_u (local.get $len) (i64.const 8))
        (i32.and (i64.eq (call $byte (i64.const 5)) (i64.const 32))
                 (i64.eq (call $byte (i64.const 6)) (i64.const 40))))
     (then
      (local.set $p (i64.const 7))
      (block $done (loop $scan
       (br_if $done (i64.ge_u (local.get $p) (local.get $len)))
       (if (i64.eq (call $byte (local.get $p)) (i64.const 41))
        (then
         (if (i64.gt_u (local.get $p) (i64.const 7))
          (then (local.set $result (i64.const 0))))
         (br $done)))
       (local.set $p (i64.add (local.get $p) (i64.const 1)))
       (br $scan)))))))
  (local.set $out (call $alloc (i64.const 8)))
  (call $store (local.get $out) (local.get $result))
  (call $output (local.get $out) (i64.const 8))
  (i32.const 0)))
`;
