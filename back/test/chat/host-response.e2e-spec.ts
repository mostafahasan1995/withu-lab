import request from 'supertest';
import {
  BUSINESS_MORPH_TYPE,
  ORDINARY_MORPH_TYPE,
} from '../../src/common/morph-types';
import { localToday } from '../../src/catalog/common/app-days';
import {
  businessIdOf,
  CatalogApp,
  createActor,
  createFixture,
  createOrdinary,
  removeBusiness,
  startCatalogApp,
  TestActor,
} from '../catalog/catalog-test-app';

type Fixture = Awaited<ReturnType<typeof createFixture>>;
type Ordinary = Awaited<ReturnType<typeof createOrdinary>>;

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms);
const day = (offset: number) =>
  new Date(`${localToday(new Date(Date.now() + offset * DAY))}T00:00:00Z`);

/**
 * The host response rate and time on the public unit page (`property.user`) and the public host
 * profile, from the host's chats of the last 90 days; plus the entry method, the current offer
 * and the current deal of the unit page.
 */
describe('Host response rate on the public unit and profile (e2e)', () => {
  let ctx: CatalogApp;
  let fx: Fixture;
  let owner: TestActor;
  let other: TestActor;
  let ownerId: string;
  let otherId: string;
  let guests: Ordinary[];
  let unitId: string;
  let entryMethodId: string;
  const ids = { offer: '', usedUp: '', deal: '' };
  const server = () => ctx.app.getHttpServer();
  const show = () =>
    request(server()).get(`/api/v1/showUnitById/${unitId}`).expect(200);
  const profile = () =>
    request(server()).get(`/api/v1/profile/${ownerId}`).expect(200);

  /** A chat of `hostId` with `guest`, its messages as [sender, time] pairs. */
  async function chat(
    hostId: string,
    guest: Ordinary,
    messages: ['guest' | 'host', Date][],
    deleted: Date | null = null,
  ) {
    const { prisma } = ctx;
    const created = await prisma.chat.create({
      data: {
        deletedAt: deleted,
        participants: {
          create: [
            { participantId: hostId, participantType: BUSINESS_MORPH_TYPE },
            { participantId: guest.id, participantType: ORDINARY_MORPH_TYPE },
          ],
        },
      },
    });
    for (const [who, at] of messages) {
      await prisma.message.create({
        data: {
          chatId: created.id,
          message: `${who} message`,
          senderId: who === 'host' ? hostId : guest.id,
          senderType:
            who === 'host' ? BUSINESS_MORPH_TYPE : ORDINARY_MORPH_TYPE,
          createdAt: at,
        },
      });
    }
  }

  beforeAll(async () => {
    ctx = await startCatalogApp();
    fx = await createFixture(ctx.prisma);
    owner = await createActor(ctx.app, 'business');
    other = await createActor(ctx.app, 'business');
    ownerId = await businessIdOf(ctx.prisma, owner.headers);
    otherId = await businessIdOf(ctx.prisma, other.headers);
    guests = await Promise.all(
      Array.from({ length: 5 }, () => createOrdinary(ctx.app)),
    );
    const { prisma } = ctx;
    entryMethodId = (
      await prisma.entryMethod.create({ data: { name: `E2E ${fx.tag}` } })
    ).id;
    const property = await prisma.property.create({
      data: {
        userId: ownerId,
        name: 'E2E host response',
        isComplete: true,
        location: { create: { lat: '24.7', lng: '46.7', city: 'Riyadh' } },
      },
    });
    unitId = (
      await prisma.unit.create({
        data: {
          propertyId: property.id,
          title: 'Host response unit',
          status: 'active',
          acceptByAdmin: 'accepted',
          isComplete: true,
          reservationType: 'auto',
          unitCategoryId: fx.categoryId,
          entryMethodId,
          price: { create: { price: 300, type: 'day' } },
        },
      })
    ).id;
    // Running offers: one with uses left, one used up; an expired one; a live and an old deal.
    ids.usedUp = (
      await prisma.offer.create({
        data: {
          name: 'Used up',
          unitId,
          typeOffer: 'percent',
          valueOffer: 30,
          numUsage: 2,
          remainingUsage: 2,
          from: day(-3),
          to: day(10),
        },
      })
    ).id;
    ids.offer = (
      await prisma.offer.create({
        data: {
          name: 'Winter',
          unitId,
          typeOffer: 'percent',
          valueOffer: 15,
          numUsage: 5,
          remainingUsage: 1,
          from: day(-1),
          to: day(20),
        },
      })
    ).id;
    await prisma.offer.create({
      data: {
        name: 'Over',
        unitId,
        typeOffer: 'fixed',
        valueOffer: 50,
        numUsage: 5,
        from: day(-30),
        to: day(-2),
      },
    });
    await prisma.deal.create({
      data: { unitId, userId: ownerId, price: 100, expireAt: ago(HOUR) },
    });
    ids.deal = (
      await prisma.deal.create({
        data: {
          unitId,
          userId: ownerId,
          price: 250,
          expireAt: new Date(Date.now() + DAY),
        },
      })
    ).id;
  });

  afterAll(async () => {
    const { prisma } = ctx;
    const accounts = [ownerId, otherId, ...guests.map((g) => g.id)];
    await prisma.chat.deleteMany({
      where: { participants: { some: { participantId: { in: accounts } } } },
    });
    await removeBusiness(prisma, ownerId);
    await removeBusiness(prisma, otherId);
    await prisma.entryMethod.delete({ where: { id: entryMethodId } });
    for (const guest of guests) {
      await guest.remove();
    }
    await fx.remove();
    await ctx.close();
  });

  it('shows the entry method, the offer and the deal the price engine uses today', async () => {
    const res = await show();
    expect(res.body.data.entry_method).toEqual({
      id: entryMethodId,
      name: `E2E ${fx.tag}`,
    });
    expect(res.body.data.current_offer).toMatchObject({
      id: ids.offer,
      name: 'Winter',
      type_offer: 'percent',
      // Decimals are strings, as in the other offer and deal answers.
      value_offer: '15',
      from: localToday(new Date(Date.now() - DAY)),
      to: localToday(new Date(Date.now() + 20 * DAY)),
    });
    expect(res.body.data.current_deal).toMatchObject({
      id: ids.deal,
      price: '250',
    });
    expect(res.body.data.discount_price.value_offer).toBe(15);
  });

  it('has no response rate before the host has 3 conversations', async () => {
    await chat(ownerId, guests[0], [
      ['guest', ago(10 * DAY)],
      ['host', ago(10 * DAY - 20 * MIN)],
    ]);
    await chat(ownerId, guests[1], [
      ['guest', ago(5 * DAY)],
      ['host', ago(5 * DAY - 30 * MIN)],
    ]);
    // Unanswered for 2 hours only: not counted yet.
    await chat(ownerId, guests[2], [['guest', ago(2 * HOUR)]]);
    const res = await show();
    expect(res.body.data.property.user).toMatchObject({
      id: ownerId,
      response_rate: null,
      response_time: null,
    });
    expect((await profile()).body.data.user).toMatchObject({
      response_rate: null,
      response_time: null,
    });
  });

  it('counts the conversations of the last 90 days of this host only', async () => {
    // A late answer (2 days): counted, not in time.
    await chat(ownerId, guests[3], [
      ['guest', ago(3 * DAY)],
      ['guest', ago(3 * DAY - HOUR)],
      ['host', ago(DAY)],
    ]);
    // Older than 90 days, a deleted chat, and another host's chat: not counted.
    await chat(ownerId, guests[4], [
      ['guest', ago(100 * DAY)],
      ['host', ago(95 * DAY)],
    ]);
    await chat(ownerId, guests[4], [['guest', ago(20 * DAY)]], new Date());
    await chat(otherId, guests[4], [['guest', ago(20 * DAY)]]);

    // 3 counted: 20 min and 30 min (in time), 2 days (late) -> 67%, median 30 min.
    const unit = (await show()).body.data.property.user;
    expect(unit).toMatchObject({
      response_rate: 67,
      response_time: 'within_hour',
    });
    const host = (await profile()).body.data.user;
    expect(host).toMatchObject({
      id: ownerId,
      response_rate: 67,
      response_time: 'within_hour',
    });
    // The other host has one unanswered chat only.
    const otherProfile = await request(server())
      .get(`/api/v1/profile/${otherId}`)
      .expect(200);
    expect(otherProfile.body.data.user).toMatchObject({
      response_rate: null,
      response_time: null,
    });
  });
});
