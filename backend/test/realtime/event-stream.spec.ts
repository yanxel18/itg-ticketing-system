import { describe, it, expect, beforeEach } from 'vitest';
import { createEventStream } from '../../src/realtime/event-stream';
import { InProcessEventBus, RealtimeEvent, REALTIME_EVENTS } from '../../src/realtime/event-bus';

function event(over: Partial<RealtimeEvent> = {}): RealtimeEvent {
  return { type: REALTIME_EVENTS.TICKET_UPDATED, ticketId: 't-1', ...over };
}

const acceptAll = () => true;
const mapTo = (e: RealtimeEvent) => ({ ticketEvents: { type: e.type, ticketId: e.ticketId } });

describe('createEventStream', () => {
  let bus: InProcessEventBus;
  beforeEach(() => {
    bus = new InProcessEventBus();
  });

  it('is an AsyncIterable (graphql-js rejects anything else)', () => {
    const stream = createEventStream(bus, 'ticket', acceptAll, mapTo);
    expect(Symbol.asyncIterator in stream).toBe(true);
    expect(typeof stream[Symbol.asyncIterator]).toBe('function');
  });

  it('yields mapped events published after the consumer awaits', async () => {
    const stream = createEventStream(bus, 'ticket', acceptAll, mapTo);
    const it = stream[Symbol.asyncIterator]();
    const nextPromise = it.next(); // pending — no event yet
    bus.publish(event({ type: REALTIME_EVENTS.TICKET_CREATED }), 'ticket');
    const result = await nextPromise;
    expect(result.done).toBe(false);
    expect(result.value).toEqual({ ticketEvents: { type: 'ticket.created', ticketId: 't-1' } });
    await it.return?.();
  });

  it('buffers events that arrive while no consumer is awaiting, then drains in order', async () => {
    const stream = createEventStream(bus, 'ticket', acceptAll, mapTo);
    // Publish before anyone calls next() — these must be buffered, not lost.
    bus.publish(event({ ticketId: 'a' }), 'ticket');
    bus.publish(event({ ticketId: 'b' }), 'ticket');
    const it = stream[Symbol.asyncIterator]();
    const first = await it.next();
    const second = await it.next();
    expect(first.value).toEqual({ ticketEvents: { type: 'ticket.updated', ticketId: 'a' } });
    expect(second.value).toEqual({ ticketEvents: { type: 'ticket.updated', ticketId: 'b' } });
    await it.return?.();
  });

  it('applies the filter — filtered-out events never reach the consumer', async () => {
    const onlyT1 = (e: RealtimeEvent) => e.ticketId === 't-1';
    const stream = createEventStream(bus, 'ticket', onlyT1, mapTo);
    const it = stream[Symbol.asyncIterator]();
    const nextPromise = it.next();
    bus.publish(event({ ticketId: 'other' }), 'ticket'); // filtered out
    bus.publish(event({ ticketId: 't-1' }), 'ticket'); // passes
    const result = await nextPromise;
    expect(result.value).toEqual({ ticketEvents: { type: 'ticket.updated', ticketId: 't-1' } });
    await it.return?.();
  });

  it('return() marks the stream done and resolves a pending next() immediately', async () => {
    const stream = createEventStream(bus, 'ticket', acceptAll, mapTo);
    const it = stream[Symbol.asyncIterator]();
    const nextPromise = it.next(); // pending
    // A pending next() must not hang when the client leaves mid-await.
    const ret = await it.return?.();
    expect(ret).toEqual({ value: undefined, done: true });
    const settled = await nextPromise;
    expect(settled.done).toBe(true);
  });

  it('return() unsubscribes from the bus (no listener leak)', async () => {
    const stream = createEventStream(bus, 'ticket', acceptAll, mapTo);
    const it = stream[Symbol.asyncIterator]();
    await it.return?.();
    // After teardown, publishing must not queue anything or throw.
    bus.publish(event(), 'ticket');
    const result = await it.next();
    expect(result.done).toBe(true);
  });

  it('next() after done resolves done without hanging', async () => {
    const stream = createEventStream(bus, 'ticket', acceptAll, mapTo);
    const it = stream[Symbol.asyncIterator]();
    await it.return?.();
    const result = await it.next();
    expect(result.done).toBe(true);
  });

  it('supports for-await consumption and stops on break (calls return)', async () => {
    const stream = createEventStream(bus, 'ticket', acceptAll, mapTo);
    bus.publish(event({ ticketId: 'x' }), 'ticket');
    let count = 0;
    for await (const item of stream) {
      count += 1;
      expect(item.ticketEvents.ticketId).toBe('x');
      break; // triggers return() → teardown
    }
    expect(count).toBe(1);
    // The bus listener is gone, so a later publish is inert.
    bus.publish(event({ ticketId: 'y' }), 'ticket');
  });
});
