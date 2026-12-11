//! TEST-only qualification of the official Extism/Wasmtime APIs.
//! No production runtime, supervisor, plugin SDK or public admission is supplied.
#![forbid(unsafe_code)]

#[cfg(test)]
mod tests {
    use extism::{Error, Function, Manifest, Plugin, PluginBuilder, UserData, Val, ValType, Wasm};
    use std::io::ErrorKind;
    use std::net::{TcpListener, TcpStream};
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Arc, Mutex};
    use std::time::Duration;
    use wasmtime::{Config, PoolingAllocationConfig};

    const PAGE: usize = 65_536;
    // The official Extism kernel itself declares a 1 MiB initial memory.
    // The same absolute pool capacity bounds that kernel, each guest memory and GC.
    const MEMORY_BYTES: usize = 16 * PAGE;
    const TABLE_ELEMENTS: usize = 16;
    const GENEROUS_FUEL: u64 = 5_000_000;
    const SCARCE_FUEL: u64 = 10_000;
    const MAX_EVENTS: usize = 16;

    struct Receiver {
        authorized: Arc<AtomicBool>,
        events: Arc<Mutex<Vec<i32>>>,
    }

    impl Receiver {
        fn new() -> Self {
            Self {
                authorized: Arc::new(AtomicBool::new(true)),
                events: Arc::new(Mutex::new(Vec::new())),
            }
        }

        fn function(&self) -> Function {
            let authorized = Arc::clone(&self.authorized);
            let events = Arc::clone(&self.events);
            Function::new(
                "receive",
                [ValType::I32],
                [],
                UserData::new(()),
                move |_plugin, inputs, _outputs, _data| {
                    if !authorized.load(Ordering::SeqCst) {
                        return Err(Error::msg("qualification.receiver-denied"));
                    }
                    let Some(Val::I32(value)) = inputs.first() else {
                        return Err(Error::msg("qualification.invalid-receiver-input"));
                    };
                    let mut events = events
                        .lock()
                        .map_err(|_| Error::msg("qualification.receiver-poisoned"))?;
                    if events.len() == MAX_EVENTS {
                        return Err(Error::msg("qualification.receiver-limit"));
                    }
                    events.push(*value);
                    Ok(())
                },
            )
            .with_namespace("qualification")
        }

        fn values(&self) -> Vec<i32> {
            self.events.lock().expect("receiver lock").clone()
        }
    }

    // This is a fixture adapter to an existing SDK. All specimens are fixed,
    // small WAT modules; no arbitrary URL, path, binary or Host service is accepted.
    fn plugin(
        wat: &str,
        receiver: &Receiver,
        initialization_fuel: u64,
        call_fuel: u64,
    ) -> Result<Plugin, Error> {
        assert!(!wat.is_empty() && wat.len() <= 4_096);
        assert_eq!(extism::extism_version().trim_end_matches('\0'), "1.42.0");

        let mut pool = PoolingAllocationConfig::default();
        pool.total_core_instances(4)
            .max_core_instance_size(64 * 1_024)
            .total_memories(4)
            .max_memories_per_module(1)
            .max_memory_size(MEMORY_BYTES)
            .total_tables(2)
            .max_tables_per_module(1)
            .table_elements(TABLE_ELEMENTS)
            .total_gc_heaps(1);

        let mut config = Config::new();
        config
            .allocation_strategy(pool)
            .memory_reservation(MEMORY_BYTES as u64)
            .memory_reservation_for_growth(0)
            .memory_may_move(false)
            .memory_guard_size(PAGE as u64)
            .gc_heap_reservation(MEMORY_BYTES as u64)
            .gc_heap_reservation_for_growth(0)
            .gc_heap_may_move(false)
            .gc_heap_guard_size(PAGE as u64)
            .max_wasm_stack(64 * 1_024);

        let mut manifest = Manifest::new([Wasm::data(wat.as_bytes().to_vec())])
            .disallow_all_hosts()
            .with_memory_max(32)
            .with_timeout(Duration::from_secs(5));
        manifest.allowed_paths = Some(Default::default());
        manifest.memory.max_var_bytes = Some(0);
        manifest.memory.max_http_response_bytes = Some(1_024);

        PluginBuilder::new(manifest)
            .with_wasi(false)
            .with_functions([receiver.function()])
            .with_fuel_limit(call_fuel)
            .with_initialization_fuel_limit(initialization_fuel)
            .with_wasmtime_config(config)
            .with_cache_disabled()
            .build()
    }

    fn invoke(plugin: &mut Plugin, name: &str, input: &str) -> Result<(), Error> {
        assert!(input.len() <= 1_024);
        let output: &[u8] = plugin.call(name, input)?;
        assert!(output.is_empty(), "These witnesses report only to their explicit receiver");
        Ok(())
    }

    fn contains_error(error: &Error, fragment: &str) {
        assert!(
            error.chain().any(|cause| cause.to_string().contains(fragment)),
            "expected {fragment:?}, observed {error:#}"
        );
    }

    const ARITHMETIC: &str = r#"(module
      (import "qualification" "receive" (func $receive (param i32)))
      (func (export "run")
        (call $receive (i32.add (i32.const 7) (i32.const 3)))))"#;

    #[test]
    fn useful_operation_and_current_authority_revocation() {
        let receiver = Receiver::new();
        let mut plugin = plugin(ARITHMETIC, &receiver, GENEROUS_FUEL, GENEROUS_FUEL)
            .expect("bounded native profile");
        invoke(&mut plugin, "run", "").expect("useful arithmetic");
        assert_eq!(receiver.values(), vec![10]);

        receiver.authorized.store(false, Ordering::SeqCst);
        let error = invoke(&mut plugin, "run", "").expect_err("current receiver authority");
        contains_error(&error, "qualification.receiver-denied");
        assert_eq!(receiver.values(), vec![10]);
    }

    #[test]
    fn filesystem_process_and_privileged_ipc_imports_are_absent() {
        let imports = [
            (
                r#"(import "wasi_snapshot_preview1" "path_open"
                  (func (param i32 i32 i32 i32 i32 i64 i64 i32 i32) (result i32)))"#,
                "wasi_snapshot_preview1",
            ),
            (
                r#"(import "wasi_snapshot_preview1" "proc_exit" (func (param i32)))"#,
                "wasi_snapshot_preview1",
            ),
            (
                r#"(import "qualification" "privileged_ipc" (func))"#,
                "privileged_ipc",
            ),
        ];
        for (import, expected) in imports {
            let receiver = Receiver::new();
            let wat = format!("(module {import} (func (export \"run\")))");
            let result = plugin(&wat, &receiver, GENEROUS_FUEL, GENEROUS_FUEL)
                .and_then(|mut p| invoke(&mut p, "run", ""));
            let error = result.expect_err("no import capability");
            contains_error(&error, expected);
            assert!(receiver.values().is_empty());
        }
    }

    #[test]
    fn disabled_http_does_not_reach_an_independently_reachable_receiver() {
        let listener = TcpListener::bind("127.0.0.1:0").expect("loopback receiver");
        listener.set_nonblocking(true).expect("nonblocking observer");
        let address = listener.local_addr().expect("receiver address");

        // Positive control proves the real receiver accepts a connection.
        let proof = TcpStream::connect(address).expect("receiver positive control");
        let (accepted, _) = listener.accept().expect("positive connection observed");
        drop(accepted);
        drop(proof);

        let receiver = Receiver::new();
        let wat = r#"(module
          (import "qualification" "receive" (func $receive (param i32)))
          (import "extism:host/env" "input_offset" (func $input (result i64)))
          (import "extism:host/env" "http_request" (func $http (param i64 i64) (result i64)))
          (func (export "run")
            (call $receive (i32.const 40))
            (drop (call $http (call $input) (i64.const 0)))
            (call $receive (i32.const 41))))"#;
        let mut plugin =
            plugin(wat, &receiver, GENEROUS_FUEL, GENEROUS_FUEL).expect("HTTP witness");
        let input = format!(r#"{{"url":"http://{address}/denied","method":"GET"}}"#);
        let error = invoke(&mut plugin, "run", &input).expect_err("HTTP feature disabled");
        contains_error(&error, "http_request is not enabled");
        assert_eq!(receiver.values(), vec![40]);
        assert!(matches!(listener.accept(), Err(error) if error.kind() == ErrorKind::WouldBlock));
    }

    const INITIALIZATION: &str = r#"(module
      (import "qualification" "receive" (func $receive (param i32)))
      (func $initialize (local $remaining i32)
        (call $receive (i32.const 10))
        (local.set $remaining (i32.const 100000))
        (loop $again
          (local.set $remaining (i32.sub (local.get $remaining) (i32.const 1)))
          (br_if $again (local.get $remaining)))
        (call $receive (i32.const 11)))
      (start $initialize)
      (func (export "run") (call $receive (i32.const 12))))"#;

    #[test]
    fn initialization_has_its_own_finite_fuel_budget() {
        let positive = Receiver::new();
        let mut p = plugin(INITIALIZATION, &positive, GENEROUS_FUEL, GENEROUS_FUEL)
            .expect("positive initialization profile");
        // Extism links this reactor during build, then instantiates the main
        // module again for the first call. Both starts use initialization fuel.
        assert_eq!(positive.values(), vec![10, 11], "build-time reactor initialization");
        invoke(&mut p, "run", "").expect("finite initialization completes");
        assert_eq!(positive.values(), vec![10, 11, 10, 11, 12]);

        let denied = Receiver::new();
        let result = plugin(INITIALIZATION, &denied, SCARCE_FUEL, GENEROUS_FUEL)
            .and_then(|mut p| invoke(&mut p, "run", ""));
        contains_error(&result.expect_err("initialization budget"), "fuel");
        assert_eq!(denied.values(), vec![10], "Guest entered; later effects were stopped");
    }

    const WORK: &str = r#"(module
      (import "qualification" "receive" (func $receive (param i32)))
      (func (export "work") (local $remaining i32)
        (call $receive (i32.const 20))
        (local.set $remaining (i32.const 100000))
        (loop $again
          (local.set $remaining (i32.sub (local.get $remaining) (i32.const 1)))
          (br_if $again (local.get $remaining)))
        (call $receive (i32.const 21)))
      (func (export "ping") (call $receive (i32.const 22))))"#;

    #[test]
    fn call_fuel_stops_real_execution_and_returns_control_for_useful_work() {
        let positive = Receiver::new();
        let mut p =
            plugin(WORK, &positive, GENEROUS_FUEL, GENEROUS_FUEL).expect("positive work");
        invoke(&mut p, "work", "").expect("finite work completes");
        assert_eq!(positive.values(), vec![20, 21]);

        let denied = Receiver::new();
        let mut p = plugin(WORK, &denied, GENEROUS_FUEL, SCARCE_FUEL).expect("call budget");
        contains_error(&invoke(&mut p, "work", "").expect_err("call budget"), "fuel");
        assert_eq!(denied.values(), vec![20], "The native call stopped before its next effect");
        invoke(&mut p, "ping", "").expect("a subsequent bounded call succeeds");
        assert_eq!(denied.values(), vec![20, 22]);
    }

    #[test]
    fn pool_bounds_guest_linear_memory_independently_of_declared_maximum() {
        let receiver = Receiver::new();
        let wat = r#"(module
          (import "qualification" "receive" (func $receive (param i32)))
          (memory 1)
          (func (export "small")
            (drop (memory.grow (i32.const 1)))
            (call $receive (memory.size)))
          (func (export "exceed")
            (call $receive (i32.const 30))
            (if (i32.ne (memory.grow (i32.const 16)) (i32.const -1))
              (then unreachable))))"#;
        let mut p = plugin(wat, &receiver, GENEROUS_FUEL, GENEROUS_FUEL).expect("linear witness");
        invoke(&mut p, "small", "").expect("small guest allocation");
        assert_eq!(receiver.values(), vec![2]);

        // A pool refusal can return -1 or the Extism limiter's explicit oom trap.
        // A successful grow would execute unreachable and must never satisfy this oracle.
        if let Err(error) = invoke(&mut p, "exceed", "") {
            contains_error(&error, "oom");
        }
        assert_eq!(receiver.values(), vec![2, 30]);
    }

    #[test]
    fn pool_bounds_table_growth_without_a_guest_declared_maximum() {
        let receiver = Receiver::new();
        let wat = r#"(module
          (import "qualification" "receive" (func $receive (param i32)))
          (table 1 funcref)
          (func (export "small")
            (drop (table.grow (ref.null func) (i32.const 1)))
            (call $receive (table.size)))
          (func (export "exceed")
            (call $receive (i32.const 50))
            (if (i32.ne (table.grow (ref.null func) (i32.const 16)) (i32.const -1))
              (then unreachable))))"#;
        let mut p = plugin(wat, &receiver, GENEROUS_FUEL, GENEROUS_FUEL).expect("table witness");
        invoke(&mut p, "small", "").expect("small table allocation");
        assert_eq!(receiver.values(), vec![2]);
        invoke(&mut p, "exceed", "").expect("table.grow must report its bounded refusal");
        assert_eq!(receiver.values(), vec![2, 50]);
    }

    #[test]
    fn pool_bounds_gc_allocation_and_prevents_the_following_effect() {
        let receiver = Receiver::new();
        let wat = r#"(module
          (type $bytes (array (mut i8)))
          (import "qualification" "receive" (func $receive (param i32)))
          (func (export "small")
            (call $receive (array.len (array.new_default $bytes (i32.const 8)))))
          (func (export "exceed")
            (call $receive (i32.const 60))
            (drop (array.new_default $bytes (i32.const 2097152)))
            (call $receive (i32.const 61))))"#;
        let mut p = plugin(wat, &receiver, GENEROUS_FUEL, GENEROUS_FUEL).expect("GC witness");
        invoke(&mut p, "small", "").expect("small GC allocation");
        assert_eq!(receiver.values(), vec![8]);
        let error = invoke(&mut p, "exceed", "").expect_err("GC pool limit");
        let message = format!("{error:#}").to_lowercase();
        assert!(
            message.contains("alloc") || message.contains("memory") || message.contains("heap"),
            "expected GC resource refusal, observed {message}"
        );
        assert!(!message.contains("fuel"), "This specimen must test memory, not fuel");
        assert_eq!(receiver.values(), vec![8, 60]);
    }

    #[test]
    fn pool_refuses_excess_initial_sizes_and_multiple_guest_resources() {
        for (declarations, expected) in [
            ("(memory 17)", "memor"),
            ("(table 17 funcref)", "table"),
            ("(memory 1) (memory 1)", "memor"),
            ("(table 1 funcref) (table 1 funcref)", "table"),
        ] {
            let receiver = Receiver::new();
            let wat = format!("(module {declarations} (func (export \"run\")))");
            let result = plugin(&wat, &receiver, GENEROUS_FUEL, GENEROUS_FUEL)
                .and_then(|mut p| invoke(&mut p, "run", ""));
            let error = result.expect_err("pool admission limit");
            contains_error(&error, expected);
            assert!(receiver.values().is_empty());
        }
    }
}
