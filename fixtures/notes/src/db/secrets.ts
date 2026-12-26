import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { MikroORM } from "@mikro-orm/sqlite";
import type { SecretStore } from "@extension-foundation/host";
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
  const key = keyIn(directory);
  return {
    async put(ref, value) {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(ref));
      const sealed = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
      await orm.em.fork().upsert(Secret, { ref, value: Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString("base64") });
    },
    async get(ref) {
      const row = await orm.em.fork().findOne(Secret, { ref });
      if (row === null) return undefined;
      const bytes = Buffer.from(row.value, "base64");
      const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES })
        .setAAD(Buffer.from(ref)).setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
      return Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
    },
    async remove(ref) {
      await orm.em.fork().nativeDelete(Secret, { ref });
    },
  };
}
