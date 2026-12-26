import { objectCopy } from "./lines.ts"
import type { FinishedLine, Line, ObjectRef, StartedLine } from "./lines.ts"

export interface Activity {
  readonly started: StartedLine
  /** "running", "unknown", "done" or a code. */
  readonly result: string
  readonly objects: readonly ObjectRef[]
}

const unique = (objects: readonly ObjectRef[]): readonly ObjectRef[] => [
  ...new Map(objects.map((object) => [JSON.stringify(objectCopy(object)), object])).values(),
]

/** Lines of one activity joined, newest start first; one without its "started" line is left out. */
export function joinActivities(
  lines: readonly Line[],
  open: (activity: string) => boolean,
  limit: number,
): readonly Activity[] {
  const starts: StartedLine[] = []
  const ends = new Map<string, FinishedLine>()
  for (const line of lines) {
    if (line.kind === "started") {
      starts.push(line)
    } else if (line.kind === "finished") {
      ends.set(line.activity, line)
    }
  }
  return starts.toSorted((left, right) => right.at - left.at).slice(0, limit).map((started) => {
    const finished = ends.get(started.activity)
    return {
      started,
      result: finished?.result ?? (open(started.activity) ? "running" : "unknown"),
      objects: unique([...started.objects, ...(finished?.objects ?? [])]),
    }
  })
}
