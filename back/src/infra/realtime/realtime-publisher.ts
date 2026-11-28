/** Provider name of the realtime publisher. */
export const REALTIME_PUBLISHER = 'REALTIME_PUBLISHER';

export interface RealtimePublisher {
  /** Sends an event to a channel (full name, e.g. `private-user.<id>`). */
  publish(channel: string, event: string, payload: unknown): Promise<void>;

  /** Only for publishers that depend on a service which can be down; rejects when it is. */
  ping?(): Promise<void>;
}
