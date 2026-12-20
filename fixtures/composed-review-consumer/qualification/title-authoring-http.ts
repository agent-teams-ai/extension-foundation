/** Bound raw HTTP bytes before retaining them; decode UTF-8 only after joining chunks. */
export async function readTitleAuthoringHttpText(chunks: AsyncIterable<Uint8Array>, limit: number): Promise<string> {
  const captured: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of chunks) {
    size += chunk.byteLength;
    if (size > limit) throw new Error("title-http-byte-budget");
    captured.push(chunk);
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(captured, size));
}

