// Exact self-contained JavaScript bytes are the signed UTF-8 artifact under test.
export const publicationSource = `\uFEFF// Original UTF-8: Привет Мир 🚀
globalThis.efArtifactWitness.evaluations++;
export function publish(title) {
  globalThis.efArtifactWitness.effects++;
  return { title, slug: title.toLowerCase().replaceAll(" ", "-") };
}
`;
