import type { PageElement, PageRoot } from "../contract/index.ts"
import type { EditRender } from "./typed-edit.ts"

/** The port through which generated code draws the standard components of an application. Members are only added. */
export interface ViewHost {
  /** Makes detached elements only and registers nothing. Called while rendering, the result may be dropped. */
  create(kind: string): DrawnComponent
  /** An error that React did not catch. The Host closes the view and shows the default content. */
  failed(error: unknown): void
}

/** Page-local field presentation supplied by the Kit bridge, not an author input. */
export interface DrawnFieldPresentation {
  readonly editTransition?: EditRender["transition"]
}

export interface DrawnComponent {
  /** The generated code puts it at the place of the component. */
  readonly element: PageElement
  /** The author's children go here. */
  readonly content: PageElement | PageRoot
  /** The first call draws, later calls update; works again after close(). */
  show(props: object): void
  close(): void
}
