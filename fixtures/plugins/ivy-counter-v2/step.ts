import { defineStep } from "@extension-foundation/core";
export default defineStep<{ count: number }, { amount: number }>({
  up: old => ({ amount: old.count }), down: current => ({ count: current.amount }), examples: [{ count: 7 }],
});
