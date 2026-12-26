import { Type } from "typebox"

export const OldValue = Type.Object({ title: Type.String(), assignee: Type.Union([Type.String(), Type.Null()]) })
export const NewValue = Type.Object({ title: Type.String(), assignees: Type.Array(Type.String()) })
