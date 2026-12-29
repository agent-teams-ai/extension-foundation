/** One stdout owner. A write callback proves only that the local writable settled. */
export function connectionOutput(output: NodeJS.WritableStream, failed: (error: Error) => void) {
  let failure: Error | undefined;
  let pending = 0;
  let awaitingError = false;
  let closed = false;
  const detach = (): void => {
    if (closed && pending === 0 && !awaitingError) output.removeListener("error", onError);
  };
  const onError = (error: Error): void => {
    awaitingError = false;
    if (failure === undefined) { failure = error; failed(error); }
    detach();
  };
  output.on("error", onError);
  const line = (message: object): string => JSON.stringify(message) + "\n";
  return {
    send: (message: object): void => {
      if (closed || failure !== undefined) throw failure ?? new Error("connection-output-closed");
      output.write(line(message));
    },
    settled: (message: object): Promise<void> => {
      if (closed || failure !== undefined) return Promise.reject(failure ?? new Error("connection-output-closed"));
      return new Promise<void>((resolve, reject) => {
        pending += 1;
        let done = false;
        const finish = (error?: Error | null): void => {
          if (done) return;
          done = true;
          pending -= 1;
          if (error != null && failure === undefined) awaitingError = true;
          if (error != null) reject(error); else if (failure !== undefined) reject(failure); else resolve();
          detach();
        };
        try { output.write(line(message), finish); }
        catch (error) { if (!done) { pending -= 1; done = true; detach(); reject(error); } }
      });
    },
    close: (): void => { closed = true; detach(); },
  };
}
