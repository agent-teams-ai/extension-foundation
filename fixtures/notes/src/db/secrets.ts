import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { MikroORM } from "@mikro-orm/sqlite";
import type { SecretStore } from "@extension-foundation/host";
import { databaseOwner, withDatabase } from "./orm.ts";
import { Secret } from "./entities.ts";

const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

// A test application keeps its key next to its data; a real one asks the system for it.
function keyIn(directory: string): Buffer {
  const file = join(directory, "secrets.key");
  try {
    writeFileSync(file, randomBytes(KEY_BYTES), { mode: 0o600, flag: "wx" });
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
  }
  return readFileSync(file);
}

/** Secrets in SQLite, sealed with AES-256-GCM; the reference is bound to its value. */
export function secretStore(orm: MikroORM, directory: string): SecretStore {
  databaseOwner(orm);
  const key = keyIn(directory);
  return {
    put: (ref, value) => withDatabase(orm, async () => {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(ref));
      const sealed = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
      // References are immutable and never reused. A conflict, including a retirement fence, cannot be overwritten.
      await orm.em.fork().createQueryBuilder(Secret)
        .insert({ ref, value: Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString("base64") })
        .onConflict("ref").ignore().execute();
    }),
    get: (ref) => withDatabase(orm, async () => {
      const row = await orm.em.fork().findOne(Secret, { ref });
      // An empty sealed value is an opaque retirement fence. Even an empty secret has an IV and authentication tag.
      if (row === null || row.value === "") return undefined;
      const bytes = Buffer.from(row.value, "base64");
      const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES })
        .setAAD(Buffer.from(ref)).setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
      return Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
    }),
    remove: (ref, completion) => withDatabase(orm, async () => {
      if (completion === "settled") {
        await orm.em.fork().nativeDelete(Secret, { ref });
      } else {
        // One SQLite statement excludes a concurrent insert. No decrypted bytes survive retirement.
        await orm.em.fork().upsert(Secret, { ref, value: "" });
      }
    }),
  };
}
