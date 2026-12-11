import {
  CatalogRefusal, isIdentity, isNamespacePath,
  type CatalogQuery, type CatalogRoutes, type CatalogSourceDescriptor,
} from "./contracts.ts";

export interface CatalogRouter {
  select(query: CatalogQuery): CatalogSourceDescriptor;
}

export function createCatalogRouter(routes: CatalogRoutes): CatalogRouter {
  if (routes.sources.length > 32 || routes.exact.length > 256 || routes.namespaces.length > 256) {
    throw new CatalogRefusal("invalid-route");
  }
  const sources = new Map<string, CatalogSourceDescriptor>();
  for (const source of routes.sources) {
    if (!isIdentity(source.authorityId) || sources.has(source.authorityId)) throw new CatalogRefusal("invalid-route");
    sources.set(source.authorityId, Object.freeze({ ...source }));
  }
  const requireSource = (id: string): CatalogSourceDescriptor => {
    const source = sources.get(id);
    if (!source) throw new CatalogRefusal("invalid-route");
    return source;
  };
  const exact = new Map<string, CatalogSourceDescriptor>();
  for (const route of routes.exact) {
    if (!isIdentity(route.extensionId)) throw new CatalogRefusal("invalid-route");
    const source = requireSource(route.authorityId);
    if (exact.has(route.extensionId)) throw new CatalogRefusal("ambiguous-authority");
    exact.set(route.extensionId, source);
  }
  const seenNamespaces = new Set<string>();
  const namespaces = routes.namespaces.map(route => {
    if (!isNamespacePath(route.namespacePath)) throw new CatalogRefusal("invalid-route");
    const key = JSON.stringify(route.namespacePath);
    if (seenNamespaces.has(key)) throw new CatalogRefusal("ambiguous-authority");
    seenNamespaces.add(key);
    return { namespacePath: [...route.namespacePath], source: requireSource(route.authorityId) };
  }).sort((left, right) => right.namespacePath.length - left.namespacePath.length);
  const defaultSource = routes.defaultAuthorityId === undefined ? undefined : requireSource(routes.defaultAuthorityId);
  return Object.freeze({
    select(query: CatalogQuery): CatalogSourceDescriptor {
      if (!isIdentity(query.extensionId) || !isNamespacePath(query.namespacePath)) throw new CatalogRefusal("invalid-route");
      const selected = exact.get(query.extensionId) ?? namespaces.find(route =>
        route.namespacePath.every((id, index) => query.namespacePath.at(index) === id))?.source ?? defaultSource;
      if (!selected) throw new CatalogRefusal("unassigned-authority");
      return selected;
    },
  });
}
