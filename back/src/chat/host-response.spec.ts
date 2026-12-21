import {
  BUSINESS_MORPH_TYPE,
  ORDINARY_MORPH_TYPE,
} from '../common/morph-types';
import type { PrismaService } from '../prisma/prisma.service';
import {
  bucketOf,
  type Conversation,
  hostResponseOf,
  median,
  windowStart,
} from './host-response';
import { HostResponseService } from './host-response.service';

const NOW = new Date('2030-03-01T12:00:00Z');
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(NOW.getTime() - ms);
/** A conversation that started `startedAgo` before now and was answered `delay` later. */
const talk = (startedAgo: number, delay: number | null): Conversation => ({
  startedAt: ago(startedAgo),
  repliedAt: delay === null ? null : ago(startedAgo - delay),
});

describe('bucketOf', () => {
  it('puts the median delay in its bucket, the limits inclusive', () => {
    expect(bucketOf(0)).toBe('within_hour');
    expect(bucketOf(HOUR)).toBe('within_hour');
    expect(bucketOf(HOUR + 1)).toBe('within_few_hours');
    expect(bucketOf(6 * HOUR)).toBe('within_few_hours');
    expect(bucketOf(6 * HOUR + 1)).toBe('within_day');
    expect(bucketOf(DAY)).toBe('within_day');
    expect(bucketOf(DAY + 1)).toBe('more_than_day');
  });
});

describe('median', () => {
  it('takes the middle value, or the mean of the two middle ones', () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});

describe('hostResponseOf', () => {
  it('is null with fewer than 3 conversations', () => {
    expect(hostResponseOf([], NOW)).toEqual({
      response_rate: null,
      response_time: null,
    });
    expect(hostResponseOf([talk(DAY, MIN), talk(DAY, MIN)], NOW)).toEqual({
      response_rate: null,
      response_time: null,
    });
  });

  it('gives 100% within an hour when every guest got a quick answer', () => {
    expect(
      hostResponseOf(
        [talk(3 * DAY, 5 * MIN), talk(2 * DAY, 10 * MIN), talk(DAY, HOUR)],
        NOW,
      ),
    ).toEqual({ response_rate: 100, response_time: 'within_hour' });
  });

  it('counts a reply after 24 hours and an old unanswered chat as missed', () => {
    expect(
      hostResponseOf(
        [
          talk(10 * DAY, 2 * HOUR),
          talk(9 * DAY, 3 * HOUR),
          talk(8 * DAY, 2 * DAY),
          talk(5 * DAY, null),
        ],
        NOW,
      ),
    ).toEqual({ response_rate: 50, response_time: 'within_few_hours' });
  });

  it('rounds the rate to a whole percent', () => {
    expect(
      hostResponseOf(
        [talk(5 * DAY, MIN), talk(4 * DAY, MIN), talk(3 * DAY, 30 * HOUR)],
        NOW,
      ).response_rate,
    ).toBe(67);
  });

  it('does not count an unanswered chat younger than 24 hours yet', () => {
    const young = talk(2 * HOUR, null);
    expect(
      hostResponseOf([talk(3 * DAY, MIN), talk(2 * DAY, MIN), young], NOW),
    ).toEqual({ response_rate: null, response_time: null });
    expect(
      hostResponseOf(
        [talk(4 * DAY, MIN), talk(3 * DAY, MIN), talk(2 * DAY, MIN), young],
        NOW,
      ),
    ).toEqual({ response_rate: 100, response_time: 'within_hour' });
  });

  it('has a rate but no time when no conversation was answered', () => {
    expect(
      hostResponseOf(
        [talk(5 * DAY, null), talk(4 * DAY, null), talk(3 * DAY, null)],
        NOW,
      ),
    ).toEqual({ response_rate: 0, response_time: null });
  });

  it('takes the median of the replied delays for the time', () => {
    expect(
      hostResponseOf(
        [
          talk(9 * DAY, 10 * MIN),
          talk(8 * DAY, 20 * HOUR),
          talk(7 * DAY, 3 * DAY),
          talk(6 * DAY, 23 * HOUR),
          talk(5 * DAY, 2 * DAY),
        ],
        NOW,
      ),
    ).toEqual({ response_rate: 60, response_time: 'within_day' });
    expect(
      hostResponseOf(
        [talk(9 * DAY, 2 * DAY), talk(8 * DAY, 3 * DAY), talk(7 * DAY, MIN)],
        NOW,
      ).response_time,
    ).toBe('more_than_day');
  });
});

describe('windowStart', () => {
  it('is 90 days before now', () => {
    expect(windowStart(NOW).toISOString()).toBe('2029-12-01T12:00:00.000Z');
  });
});

describe('HostResponseService', () => {
  const HOST = '0b8f0d3e-6c1f-4a7e-9a59-5d1c0e0f0a01';
  const guest = (at: Date) => ({
    senderType: ORDINARY_MORPH_TYPE,
    createdAt: at,
  });
  const host = (at: Date) => ({
    senderType: BUSINESS_MORPH_TYPE,
    createdAt: at,
  });

  function serviceWith(chats: { messages: object[] }[]) {
    const findMany = jest.fn().mockResolvedValue(chats);
    const prisma = { chat: { findMany } } as unknown as PrismaService;
    return { service: new HostResponseService(prisma), findMany };
  }

  it('starts each chat at the guest message and replies with the next host message', async () => {
    const { service, findMany } = serviceWith([
      // The host wrote first (an answer to an older message): the guest's message starts it.
      {
        messages: [
          host(ago(5 * DAY)),
          guest(ago(4 * DAY)),
          guest(ago(4 * DAY - HOUR)),
          host(ago(4 * DAY - 2 * HOUR)),
        ],
      },
      { messages: [guest(ago(3 * DAY))] },
      { messages: [host(ago(DAY))] },
    ]);
    await expect(service.conversations(HOST, NOW)).resolves.toEqual([
      { startedAt: ago(4 * DAY), repliedAt: ago(4 * DAY - 2 * HOUR) },
      { startedAt: ago(3 * DAY), repliedAt: null },
    ]);
    const where = findMany.mock.calls[0][0].where;
    expect(where.participants.some).toMatchObject({
      participantType: BUSINESS_MORPH_TYPE,
      participantId: HOST,
    });
    expect(where.messages.some.createdAt.gte).toEqual(windowStart(NOW));
  });

  it('answers null for a host without enough chats', async () => {
    const { service } = serviceWith([
      { messages: [guest(ago(2 * DAY)), host(ago(2 * DAY - MIN))] },
    ]);
    await expect(service.of(HOST, NOW)).resolves.toEqual({
      response_rate: null,
      response_time: null,
    });
  });
});
