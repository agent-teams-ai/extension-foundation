import { allowedPackageRoles, catalogPolicy, withPackagePolicy } from "./catalog-policy.mjs";

export function createLoadAllowedPackageRoles({ loadPolicyDocument }) {
  return async (root) => allowedPackageRoles(await loadPolicyDocument(root));
}

export function createLoadPackagePolicy({ loadCatalog, loadPolicyCatalog, loadAllowedRoles }) {
  return async (root) => {
    const [catalog, policyCatalog, allowedRoles] = await Promise.all([
      loadCatalog(root),
      loadPolicyCatalog(root),
      loadAllowedRoles(root),
    ]);
    const { rootValid, ...policy } = withPackagePolicy(catalogPolicy(catalog, allowedRoles), policyCatalog);
    return policy;
  };
}
