import Desk, { type Context } from "./view";
export default function View({ ctx }: { readonly ctx: Context }) {
  return <Desk ctx={ctx} draftSlot="settings" />;
}
