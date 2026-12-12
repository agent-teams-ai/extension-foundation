export function findingFor(title: string, limit: number): string | null {
  return title.length <= limit ? null : `Title length ${title.length} exceeds ${limit}`;
}
