import { Type } from "typebox";

const session = Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER });
const closed = { additionalProperties: false };

/** The renderer may request a connection, never select its application authority. */
export const transportRequest = Type.Union([
  Type.Object({ kind: Type.Literal("open"), session }, closed),
  Type.Object({ kind: Type.Literal("close"), session }, closed),
  Type.Object({ kind: Type.Literal("message"), session, text: Type.String({ maxLength: 1048576 }) }, closed),
]);
