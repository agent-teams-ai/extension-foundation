# Dependency patches

## `@mikro-orm/core@7.2.14`

One declaration in `typings.d.ts`: `CleanTypeConfig` removes `undefined` from the picked
configuration keys. Without it, TypeScript 7.0.2 with `strict`,
`exactOptionalPropertyTypes` and `skipLibCheck: false` reports `TS2344` in
`serialization/EntitySerializer.d.ts`. No runtime code changes.

Remove the patch when this is fixed in MikroORM.
