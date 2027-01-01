import { createElement } from "react";
import { Place } from "@extension-foundation/host/react";
import type { PlacePoint } from "@extension-foundation/host/react";
import type { Capabilities, ConnectionDisplayPolicy, Subject } from "@extension-foundation/host";
import type { Json } from "@extension-foundation/core";

type Project = "P7" | "P8";
type Grant = Pick<NonNullable<ConnectionDisplayPolicy["openInstance"]>, "signal" | "current" | "onRevoked">;

/** The synthetic application owns admission and the grant; this helper owns neither. */
export interface ProjectOwner {
  readonly capabilities: (base: Capabilities) => Capabilities;
  readonly admit: (project: Project, by: Subject) => Grant | undefined;
  /** Obtained from the installed owners' descriptors/manifest, not from the renderer. */
  readonly place: (input: { readonly projectId: Project }) => { readonly target: string };
  readonly contribution: string;
  readonly readTarget: string;
}

/** Only an application-admitted native window can acquire its own Host opening. */
export function c33TestProject(owner: ProjectOwner) {
  return {
    capabilities: (base: Capabilities) => owner.capabilities(base),
    opening: (project: Project, by: Subject): NonNullable<ConnectionDisplayPolicy["openInstance"]> | undefined => {
      const grant = owner.admit(project, by);
      if (grant === undefined || grant.signal.aborted || !grant.current()) return undefined;
      return Object.freeze({ place: owner.place({ projectId: project }).target, contribution: owner.contribution,
        target: owner.readTarget, input: Object.freeze({ projectId: project }), signal: grant.signal,
        current: () => grant.current(), onRevoked: () => { grant.onRevoked(); } });
    },
  };
}

/** Render the installed view's own point; a changed/foreign descriptor cannot select another point. */
export function c33NestedPlace(expected: { readonly target: string }) {
  const target = expected.target;
  return ({ point, input }: { readonly point: PlacePoint<unknown>; readonly input: Json }) => {
    const link: unknown = point.link(undefined);
    if (typeof link !== "object" || link === null || !("target" in link) || link.target !== target) {
      throw new Error("c33-foreign-nested-point");
    }
    const constrained = Object.freeze({ link: () => Object.freeze({ target }), add: point.add });
    return createElement(Place, { point: constrained, input });
  };
}
