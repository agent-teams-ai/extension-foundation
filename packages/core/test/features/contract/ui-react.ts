import type { FC, ReactNode } from "react"; import type { Place as P, Prepared } from "../../../src/features/contract/index.ts"
export declare const Stack: FC<{ gap?: "small" | "medium" | number; children?: ReactNode }>, Text: FC<{ children?: ReactNode }>
// either a function of the open view, or a prepared call as data (ctx.prepare)
export declare function Action(props: { label: string } & ({ onPress(): void; run?: never } | { run: Prepared; onPress?: never })): ReactNode
export declare function Place<I>(props: { point: P<I, any>; input: I }): ReactNode
export declare function useCall<T>(read: () => Promise<T>, inputs: readonly unknown[]): { value?: T; error?: unknown }
