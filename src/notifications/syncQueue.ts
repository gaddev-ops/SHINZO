/** Coalesces overlapping sync requests: only the newest pending snapshot is applied.
 * Requests that arrive during an active pass are resolved when the newest pass finishes.
 */
export function createLatestOnlyQueue<Input, Output>(
  apply: (input: Input, isOutdated: () => boolean) => Promise<Output>,
) {
  let latest: Input | undefined;
  let running = false;
  let subscribers: Array<{ resolve: (value: Output) => void; reject: (reason: unknown) => void }> = [];

  async function drain() {
    while (latest !== undefined) {
      const current = latest;
      latest = undefined;
      try {
        const result = await apply(current, () => latest !== undefined);
        if (latest !== undefined) continue;
        const done = subscribers;
        subscribers = [];
        done.forEach(({ resolve }) => resolve(result));
      } catch (error) {
        if (latest !== undefined) continue;
        const failed = subscribers;
        subscribers = [];
        failed.forEach(({ reject }) => reject(error));
      }
    }
    running = false;
  }

  return (input: Input): Promise<Output> => {
    latest = input;
    const result = new Promise<Output>((resolve, reject) => {
      subscribers.push({ resolve, reject });
    });
    if (!running) {
      running = true;
      void drain();
    }
    return result;
  };
}
