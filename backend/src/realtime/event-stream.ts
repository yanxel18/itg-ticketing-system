import { EventBus, EventScope, ScopeEventMap } from './event-bus';

/**
 * Bridges the push-based {@link EventBus} to the pull-based `AsyncIterable`
 * that graphql-js requires from a subscription's `subscribe` function (it throws
 * "Subscription field must return Async Iterable" otherwise).
 *
 * The iterator buffers events that arrive while no consumer is awaiting
 * `next()` and wakes a pending `next()` the moment one does. `return()` — which
 * graphql-js calls on Complete, on error, and on client disconnect — marks the
 * stream done, resolves any pending `next()`, and unsubscribes synchronously.
 * That last point is the reason this is a hand-rolled iterator and not an async
 * generator: a generator suspended on `await` cannot be woken by `return()`, so
 * a client that leaves mid-await would hang the stream and leak the bus
 * listener. Here the wake is explicit, so teardown is always immediate.
 */
export function createEventStream<S extends EventScope, T>(
  bus: EventBus,
  scope: S,
  filter: (event: ScopeEventMap[S]) => boolean,
  map: (event: ScopeEventMap[S]) => T,
): AsyncIterable<T> {
  const queue: ScopeEventMap[S][] = [];
  let wake: ((event: ScopeEventMap[S] | null) => void) | undefined;
  let done = false;

  const handler = (event: ScopeEventMap[S]) => {
    if (done || !filter(event)) return;
    if (wake) {
      const resolve = wake;
      wake = undefined;
      resolve(event);
    } else {
      queue.push(event);
    }
  };

  const unsubscribe = bus.subscribe(scope, handler);

  return {
    [Symbol.asyncIterator](): AsyncIterator<T> {
      return {
        next(): Promise<IteratorResult<T>> {
          if (queue.length > 0) {
            return Promise.resolve({ value: map(queue.shift()!), done: false });
          }
          if (done) {
            return Promise.resolve({ value: undefined as unknown as T, done: true });
          }
          return new Promise<IteratorResult<T>>((resolve) => {
            wake = (event) => {
              wake = undefined;
              resolve(
                event === null
                  ? { value: undefined as unknown as T, done: true }
                  : { value: map(event), done: false },
              );
            };
          });
        },
        return(): Promise<IteratorResult<T>> {
          done = true;
          if (wake) {
            const resolve = wake;
            wake = undefined;
            resolve(null);
          }
          unsubscribe();
          return Promise.resolve({ value: undefined as unknown as T, done: true });
        },
      };
    },
  };
}
