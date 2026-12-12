//! The existing native resource owner, shared by the original sandbox witnesses
//! and the separately admitted, closed byte-operation TEST consumer.

use extism::{DebugOptions, Manifest, PluginBuilder, Wasm};
use std::time::Duration;
use wasmtime::{Config, PoolingAllocationConfig, ProfilingStrategy};

pub(crate) const GENEROUS_FUEL: u64 = 5_000_000;
const PAGE: usize = 65_536;
const MEMORY_BYTES: usize = 16 * PAGE;

#[cfg(test)]
thread_local! {
    static BUILDS: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
}

#[cfg(test)]
pub(crate) fn build_attempts() -> usize {
    BUILDS.with(std::cell::Cell::get)
}

pub(crate) fn bounded_builder(
    bytes: Vec<u8>,
    initialization_fuel: u64,
    call_fuel: u64,
) -> PluginBuilder<'static> {
    #[cfg(test)]
    BUILDS.with(|count| count.set(count.get() + 1));

    let mut pool = PoolingAllocationConfig::default();
    pool.total_core_instances(4)
        .max_core_instance_size(64 * 1_024)
        .total_memories(4)
        .max_memories_per_module(1)
        .max_memory_size(MEMORY_BYTES)
        .total_tables(2)
        .max_tables_per_module(1)
        .table_elements(16)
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

    let mut manifest = Manifest::new([Wasm::data(bytes)])
        .disallow_all_hosts()
        .with_memory_max(32)
        .with_timeout(Duration::from_secs(5));
    manifest.allowed_paths = Some(Default::default());
    manifest.memory.max_var_bytes = Some(0);
    manifest.memory.max_http_response_bytes = Some(1_024);

    PluginBuilder::new(manifest)
        .with_wasi(false)
        .with_fuel_limit(call_fuel)
        .with_initialization_fuel_limit(initialization_fuel)
        .with_wasmtime_config(config)
        .with_cache_disabled()
        .with_debug_options(DebugOptions {
            profiling_strategy: ProfilingStrategy::None,
            coredump: None,
            memdump: None,
            debug_info: false,
        })
}
