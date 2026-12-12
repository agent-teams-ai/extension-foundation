import { createHash, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { createServer, type Server, type ServerResponse } from "node:http";
import { canonicalize } from "@tufjs/canonical-json";
import { Key, Metadata, MetaFile, Root, Signature, Snapshot, TargetFile, Targets, Timestamp } from "@tufjs/models";
import { catalogTarget, type CatalogSnapshot, type CatalogSourceDescriptor } from "@extension-foundation/catalog";
export const sha256 = (bytes: Uint8Array): string => "sha256:" + createHash("sha256").update(bytes).digest("hex");

// TEST producer only. Official TUF models serialize/sign role metadata; Node
// implements Ed25519. There is no catalog service, custom signature protocol,
// production key custody or fabricated verification receipt here.
export interface FixtureKey {
  readonly publicKey: Key;
  readonly privateKey: KeyObject;
}
export interface FixtureKeys {
  readonly root: readonly FixtureKey[];
  readonly targets: FixtureKey;
  readonly snapshot: FixtureKey;
  readonly timestamp: FixtureKey;
}
export interface Publication {
  readonly files: ReadonlyMap<string, Buffer>;
  readonly catalogBytes: Buffer;
  readonly timestampBytes: Buffer;
}

function key(): FixtureKey {
  const pair = generateKeyPairSync("ed25519");
  const jwk = pair.publicKey.export({ format: "jwk" });
  if (!jwk.x) throw new Error("Ed25519 public coordinate missing");
  const json = { keytype: "ed25519", scheme: "ed25519", keyval: { public: Buffer.from(jwk.x, "base64url").toString("hex") } };
  return { publicKey: Key.fromJSON(sha256(Buffer.from(canonicalize(json))).slice(7), json), privateKey: pair.privateKey };
}

export const createFixtureKeys = (): FixtureKeys => ({ root: [key(), key(), key()], targets: key(), snapshot: key(), timestamp: key() });
const metadataBytes = <T extends Root | Snapshot | Targets | Timestamp>(metadata: Metadata<T>): Buffer =>
  Buffer.from(JSON.stringify(metadata.toJSON()));
function signMetadata<T extends Root | Snapshot | Targets | Timestamp>(metadata: Metadata<T>, keys: readonly FixtureKey[]): void {
  for (const signer of keys) metadata.sign(bytes => new Signature({
    keyID: signer.publicKey.keyID, sig: sign(null, bytes, signer.privateKey).toString("hex"),
  }));
}
const metaFile = (version: number, bytes: Buffer): MetaFile => new MetaFile({
  version, length: bytes.length, hashes: { sha256: sha256(bytes).slice(7) },
});

export function createFixtureRoot(
  version: number, keys: FixtureKeys, expires: string,
  signers: readonly FixtureKey[] = keys.root.slice(0, 2),
): Buffer {
  const roles = { root: keys.root, targets: [keys.targets], snapshot: [keys.snapshot], timestamp: [keys.timestamp] };
  const allKeys = [...keys.root, keys.targets, keys.snapshot, keys.timestamp];
  const root = new Metadata(Root.fromJSON({
    _type: "root", spec_version: "1.0.31", version, expires, consistent_snapshot: true,
    keys: Object.fromEntries(allKeys.map(signer => [signer.publicKey.keyID, signer.publicKey.toJSON()])),
    roles: Object.fromEntries(Object.entries(roles).map(([role, signersForRole]) => [role, {
      keyids: signersForRole.map(signer => signer.publicKey.keyID), threshold: role === "root" ? 2 : 1,
    }])),
  }));
  signMetadata(root, signers);
  return metadataBytes(root);
}

export function createPublication(
  catalog: CatalogSnapshot, keys: FixtureKeys,
  options: { readonly metadataVersion?: number; readonly timestampExpires?: string; readonly targetsSigner?: FixtureKey;
    readonly catalogBytes?: Buffer; readonly omitTarget?: boolean } = {},
): Publication {
  const version = options.metadataVersion ?? catalog.version;
  const catalogBytes = options.catalogBytes ?? Buffer.from(canonicalize(catalog));
  const digest = sha256(catalogBytes).slice(7);
  const target = new TargetFile({ path: catalogTarget, length: catalogBytes.length, hashes: { sha256: digest } });
  const targets = new Metadata(new Targets({ version, specVersion: "1.0.31", expires: catalog.expiresAt,
    targets: options.omitTarget ? {} : { [catalogTarget]: target } }));
  signMetadata(targets, [options.targetsSigner ?? keys.targets]);
  const targetsBytes = metadataBytes(targets);
  const snapshot = new Metadata(new Snapshot({ version, specVersion: "1.0.31", expires: catalog.expiresAt,
    meta: { "targets.json": metaFile(version, targetsBytes) } }));
  signMetadata(snapshot, [keys.snapshot]);
  const snapshotBytes = metadataBytes(snapshot);
  const timestamp = new Metadata(new Timestamp({ version, specVersion: "1.0.31",
    expires: options.timestampExpires ?? catalog.expiresAt, snapshotMeta: metaFile(version, snapshotBytes) }));
  signMetadata(timestamp, [keys.timestamp]);
  const timestampBytes = metadataBytes(timestamp);
  return { catalogBytes, timestampBytes, files: new Map([
    ["/metadata/" + version + ".targets.json", targetsBytes],
    ["/metadata/" + version + ".snapshot.json", snapshotBytes],
    ["/metadata/timestamp.json", timestampBytes],
    ["/targets/" + digest + "." + catalogTarget, catalogBytes],
  ]) };
}

export class CatalogRepositoryFixture {
  readonly requests: string[] = [];
  readonly files = new Map<string, Buffer>();
  private readonly server: Server;
  private baseUrl = "";
  private unavailable = false;
  private readonly paused = new Set<string>();
  private readonly waiting = new Map<string, ServerResponse[]>();

  constructor() {
    this.server = createServer((request, response) => {
      const path = request.url ?? "";
      this.requests.push(path);
      if (this.paused.has(path)) this.waiting.set(path, [...(this.waiting.get(path) ?? []), response]);
      else this.reply(path, response);
    });
  }

  private reply(path: string, response: ServerResponse): void {
    if (response.destroyed) return;
    const bytes = this.unavailable ? undefined : this.files.get(path);
    response.writeHead(this.unavailable ? 503 : bytes ? 200 : 404, { "content-type": "application/json" });
    response.end(bytes);
  }

  async start(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.server.once("error", reject);
      this.server.listen(0, "127.0.0.1", () => { this.server.off("error", reject); resolve(); });
    });
    const address = this.server.address();
    if (!address || typeof address === "string") throw new Error("TCP repository address missing");
    this.baseUrl = "http://127.0.0.1:" + address.port;
  }

  descriptor(authorityId: string, root: Uint8Array): CatalogSourceDescriptor {
    if (!this.baseUrl) throw new Error("Repository must be started");
    return { authorityId, metadataUrl: this.baseUrl + "/metadata", targetsUrl: this.baseUrl + "/targets", bootstrapRootDigest: sha256(root) };
  }
  publish(publication: Publication): void {
    for (const [path, bytes] of publication.files) this.files.set(path, Buffer.from(bytes));
  }
  setUnavailable(value: boolean): void { this.unavailable = value; }
  /** TEST fault boundary: hold one real response while the official reader persists prior metadata. */
  pause(path: string): void { this.paused.add(path); }
  resume(path: string): void {
    this.paused.delete(path);
    for (const response of this.waiting.get(path) ?? []) this.reply(path, response);
    this.waiting.delete(path);
  }
  async close(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>((resolve, reject) => this.server.close(error => error ? reject(error) : resolve()));
  }
}
