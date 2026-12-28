import { compareLeafInventories, type InputLeaf, type LeafInventory } from "@agent-teams/ci-input-proof";
import { affectedProfiles, profiles, type Profile } from "./input-map.ts";

export interface ProfileSelection {
  readonly selected: boolean;
  readonly reason: string;
}
export type Selections = Readonly<Record<Profile, ProfileSelection>>;

export function selectAll(reason: string): Selections {
  return Object.freeze({
    native: Object.freeze({ selected: true, reason }),
    registry: Object.freeze({ selected: true, reason }),
    desktop: Object.freeze({ selected: true, reason }),
    notes: Object.freeze({ selected: true, reason }),
  });
}

/** Explicit Notes desktop campaign; flags are selection facts, not execution evidence. */
export function notesDesktopProfiles(): Selections {
  const reason = "explicit:notes-desktop";
  return Object.freeze({
    native: Object.freeze({ selected: false, reason }),
    registry: Object.freeze({ selected: false, reason }),
    desktop: Object.freeze({ selected: true, reason }),
    notes: Object.freeze({ selected: true, reason }),
  });
}

function inventory(leaves: readonly InputLeaf[], profile: Profile): LeafInventory {
  return {
    version: 1, digestScheme: "git-object-sha1",
    inputs: leaves.map(leaf => ({
      ...leaf, membership: affectedProfiles(leaf.path).includes(profile) ? "closed" : "structural",
    })),
  };
}

/** The public shared kernel owns comparison; this adapter supplies only scope. */
export function selectProfiles(before: readonly InputLeaf[], after: readonly InputLeaf[]): Selections {
  // This Host does not qualify symlink targets or recursively available gitlinks.
  if (before.some(leaf => leaf.type !== "file") || after.some(leaf => leaf.type !== "file")) {
    return selectAll("unsupported-input-type");
  }
  const decisions = new Map<Profile, ProfileSelection>();
  for (const profile of profiles) {
    const previous = inventory(before, profile);
    const current = inventory(after, profile);
    const permitted = previous.inputs.filter(leaf => leaf.membership === "structural").map(leaf => leaf.path);
    const relation = compareLeafInventories(previous, current, permitted);
    decisions.set(profile, Object.freeze(relation.status === "compatible-inputs"
      ? { selected: false, reason: "not-affected" }
      : { selected: true, reason: "input-proof:" + relation.reason }));
  }
  // Fixed profile keys keep job output closed and independent of input paths.
  return Object.freeze({
    native: decisions.get("native") ?? selectAll("missing-decision").native,
    registry: decisions.get("registry") ?? selectAll("missing-decision").registry,
    desktop: decisions.get("desktop") ?? selectAll("missing-decision").desktop,
    notes: decisions.get("notes") ?? selectAll("missing-decision").notes,
  });
}
