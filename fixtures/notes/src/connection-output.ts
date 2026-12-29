/** One stdout owner. Settlement proves only a local write or terminal writable outcome. */
export function connectionOutput(output: NodeJS.WritableStream, failed: (error: Error) => void) {
  let failure: Error | undefined;
  let awaitingError = false;
  let closed = false;
  const pending = new Set<(error: Error) => void>();
  const detach = (): void => {
    if (!closed || pending.size !== 0 || awaitingError) return;
    output.removeListener("error", onError);
    output.removeListener("close", onClose);
    output.removeListener("finish", onFinish);
  };
  const terminal = (error: Error): void => {
    awaitingError = false;
    if (failure === undefined) {
      failure = error;
      for (const settle of [...pending]) settle(error);
      failed(error);
    }
    detach();
  };
  const onError = (error: Error): void => { terminal(error); };
  const onClose = (): void => { terminal(new Error("connection-output-closed")); };
  const onFinish = (): void => { terminal(new Error("connection-output-finished")); };
  output.on("error", onError);
  output.on("close", onClose);
  output.on("finish", onFinish);
  const unavailable = (): Error | undefined => failure ?? (closed || !output.writable ? new Error("connection-output-closed") : undefined);
  const line = (message: object): string => JSON.stringify(message) + "\n";
  return {
    send: (message: object): void => {
      const error = unavailable();
      if (error !== undefined) throw error;
      output.write(line(message));
    },
    settled: (message: object): Promise<void> => {
      const unavailableError = unavailable();
      if (unavailableError !== undefined) return Promise.reject(unavailableError);
      return new Promise<void>((resolve, reject) => {
        let done = false;
        const finish = (error?: Error | null): void => {
          if (done) return;
          done = true;
          pending.delete(finish);
          if (error != null && failure === undefined) awaitingError = true;
          if (error != null) reject(error); else if (failure !== undefined) reject(failure); else resolve();
          detach();
        };
        pending.add(finish);
        try { output.write(line(message), finish); }
        catch (error) { if (!done) { done = true; pending.delete(finish); detach(); reject(error); } }
      });
    },
    close: (): void => { closed = true; detach(); },
  };
}
