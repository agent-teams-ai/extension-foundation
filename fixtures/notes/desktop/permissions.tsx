import type { PluginClient } from "@extension-foundation/host/client";
import { useValue } from "@extension-foundation/core/ui/react";

export function PluginPermissions({ client, plugin, report }: { readonly client: PluginClient; readonly plugin: string; readonly report: (message: string) => void }) {
  const permissions = useValue(client.permissions(plugin));
  return <details><summary>Permissions for {plugin}</summary>{permissions === undefined ? <p>Waiting for authorized permissions</p> : <>
    <h4>Requested access</h4><ul>{permissions.items.map((item, index) => <li key={index}>{item.kind}{"target" in item ? ": " + item.target : "contribution" in item ? ": " + item.contribution : item.kind === "secret" ? ": " + item.name : ""}</li>)}</ul>
    <h4>Saved grants</h4>{permissions.grants.length === 0 ? <p>No saved grants</p> : <ul>{permissions.grants.map(grant => <li key={grant.id}>{grant.contribution}: {grant.target} ({grant.answer}, {grant.lasts})
      <button onClick={() => { void client.do.revoke({ plugin, grants: [grant.id] }).catch(() => report("Revocation was refused. Refresh the current permissions.")); }}>Revoke {grant.target}</button></li>)}</ul>}
  </>}</details>;
}
