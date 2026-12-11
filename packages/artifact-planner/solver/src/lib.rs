// SPDX-License-Identifier: MPL-2.0
// Private feasibility wrapper. Resolution is performed only by upstream PubGrub.
use pubgrub::{Dependencies, DependencyProvider, DerivationTree, External, PackageResolutionStatistics,
    PubGrubError, Ranges, resolve};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{cell::Cell, cmp::Reverse, collections::BTreeMap, error::Error, fmt};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Requirement { package: String, ranks: Vec<u32> }
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Candidate { rank: u32, dependencies: Vec<Requirement> }
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Package { name: String, candidates: Vec<Candidate> }
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Input { packages: Vec<Package>, roots: Vec<Requirement>, max_turns: u32, max_diagnostics: usize }

#[derive(Debug)]
struct Budget;
impl fmt::Display for Budget { fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result { write!(f, "budget-exhausted") } }
impl Error for Budget {}

struct Provider {
    packages: BTreeMap<String, BTreeMap<u32, Vec<Requirement>>>,
    turns: Cell<u32>,
    max_turns: u32,
}
impl DependencyProvider for Provider {
    type P = String;
    type V = u32;
    type VS = Ranges<u32>;
    type Priority = Reverse<String>;
    type M = String;
    type Err = Budget;
    fn prioritize(&self, package: &String, _: &Ranges<u32>, _: &PackageResolutionStatistics) -> Self::Priority {
        Reverse(package.clone())
    }
    fn choose_version(&self, package: &String, range: &Ranges<u32>) -> Result<Option<u32>, Budget> {
        Ok(self.packages.get(package).and_then(|versions| versions.keys().rev().find(|rank| range.contains(rank)).copied()))
    }
    fn get_dependencies(&self, package: &String, version: &u32) -> Result<Dependencies<String, Ranges<u32>, String>, Budget> {
        Ok(match self.packages.get(package).and_then(|versions| versions.get(version)) {
            Some(dependencies) => Dependencies::Available(dependencies.iter().map(|requirement| {
                (requirement.package.clone(), requirement.ranks.iter().fold(Ranges::empty(), |range, rank| range.union(&Ranges::singleton(*rank))))
            }).collect()),
            None => Dependencies::Unavailable("candidate absent from declared universe".to_string()),
        })
    }
    fn should_cancel(&self) -> Result<(), Budget> {
        let next = self.turns.get().checked_add(1).ok_or(Budget)?;
        self.turns.set(next);
        if self.turns.get() > self.max_turns { Err(Budget) } else { Ok(()) }
    }
}

fn ranks(provider: &Provider, package: &String, range: &Ranges<u32>) -> Vec<u32> {
    provider.packages.get(package).map(|versions| versions.keys().filter(|rank| range.contains(rank)).copied().collect()).unwrap_or_default()
}

// Preserve causal leaves; internal solver ranks are translated by the private TS adapter.
fn diagnose(tree: &DerivationTree<String, Ranges<u32>, String>, provider: &Provider, limit: usize) -> Option<Vec<Value>> {
    let mut pending = vec![tree];
    let mut leaves = Vec::new();
    let mut visited = 0;
    while let Some(node) = pending.pop() {
        visited += 1;
        if visited > limit { return None; }
        match node {
            DerivationTree::Derived(derived) => { pending.push(&derived.cause2); pending.push(&derived.cause1); }
            DerivationTree::External(external) => leaves.push(match external {
                External::NotRoot(package, rank) => json!({ "kind": "root", "package": package, "ranks": [rank] }),
                External::NoVersions(package, range) => json!({ "kind": "no-candidate", "package": package, "ranks": ranks(provider, package, range) }),
                External::FromDependencyOf(package, range, dependency, allowed) => json!({ "kind": "dependency", "package": package,
                    "ranks": ranks(provider, package, range), "dependency": dependency, "allowed": ranks(provider, dependency, allowed) }),
                External::Custom(package, range, reason) => json!({ "kind": "unavailable", "package": package, "ranks": ranks(provider, package, range), "reason": reason }),
            }),
        }
    }
    leaves.sort_by_key(|value| value.to_string());
    leaves.dedup();
    Some(leaves)
}

fn solve(input: Input) -> Value {
    let mut packages = BTreeMap::new();
    for package in input.packages {
        if package.name == "@root" || packages.contains_key(&package.name) { return json!({ "status": "invalid-engine-input" }); }
        let mut candidates = BTreeMap::new();
        for candidate in package.candidates {
            if candidate.rank == 0 || candidates.insert(candidate.rank, candidate.dependencies).is_some() {
                return json!({ "status": "invalid-engine-input" });
            }
        }
        packages.insert(package.name, candidates);
    }
    packages.insert("@root".to_string(), BTreeMap::from([(1, input.roots)]));
    let provider = Provider { packages, turns: Cell::new(0), max_turns: input.max_turns };
    let mut result = match resolve(&provider, "@root".to_string(), 1u32) {
        Ok(selected) => {
            let selected: BTreeMap<_, _> = selected.into_iter().filter(|(package, _)| package != "@root").collect();
            json!({ "status": "solved", "selected": selected })
        }
        Err(PubGrubError::NoSolution(tree)) => match diagnose(&tree, &provider, input.max_diagnostics) {
            Some(diagnostics) => json!({ "status": "unsatisfiable", "diagnostics": diagnostics }),
            None => json!({ "status": "budget-exhausted", "budget": "diagnostics" }),
        },
        Err(PubGrubError::ErrorInShouldCancel(_)) => json!({ "status": "budget-exhausted", "budget": "turns" }),
        Err(error) => json!({ "status": "engine-error", "message": error.to_string() }),
    };
    result["turns"] = json!(provider.turns.get());
    result
}

// Narrow owned-buffer ABI; only the trusted Host adapter calls these exports.
#[unsafe(no_mangle)]
pub extern "C" fn allocate(length: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; length].into_boxed_slice()).cast::<u8>()
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn deallocate(pointer: *mut u8, length: usize) {
    unsafe { drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(pointer, length))); }
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn solve_json(pointer: *const u8, length: usize) -> u64 {
    let input = unsafe { std::slice::from_raw_parts(pointer, length) };
    let result = match serde_json::from_slice::<Input>(input) {
        Ok(value) => solve(value),
        Err(error) => json!({ "status": "invalid-engine-input", "message": error.to_string() }),
    };
    let output = result.to_string().into_bytes().into_boxed_slice();
    let length = output.len() as u64;
    let pointer = Box::into_raw(output).cast::<u8>() as u64;
    (pointer << 32) | length
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finite_turn_budget_preserves_attempt_counts() {
        let provider = Provider { packages: BTreeMap::new(), turns: Cell::new(0), max_turns: 1 };
        assert!(provider.should_cancel().is_ok());
        assert_eq!(provider.turns.get(), 1);
        assert!(provider.should_cancel().is_err());
        assert_eq!(provider.turns.get(), 2);
    }

    #[test]
    fn maximum_turn_budget_still_refuses_the_next_turn() {
        let provider = Provider { packages: BTreeMap::new(), turns: Cell::new(u32::MAX - 1), max_turns: u32::MAX };
        assert!(provider.should_cancel().is_ok());
        assert_eq!(provider.turns.get(), u32::MAX);
        assert!(provider.should_cancel().is_err());
        assert_eq!(provider.turns.get(), u32::MAX);
        assert!(provider.should_cancel().is_err());
        assert_eq!(provider.turns.get(), u32::MAX);
    }
}
