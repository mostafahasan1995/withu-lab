import request from 'supertest';
import { CHAT_EVENTS, conversationChannel } from '../../src/infra/realtime';
import { ChatFixture, seedChat, startChatFixture } from './chat-fixture';

describe('Ordinary chat (e2e)', () => {
  let f: ChatFixture;
  const server = () => f.app.getHttpServer();
  const T = () => f.tenant.headers;
  const published = (event: string) =>
    f.publisher.published.filter((p) => p.event === event);

  beforeAll(async () => {
    f = await startChatFixture();
  });

  afterAll(() => f.close());

  describe('POST ordinaries/chats', () => {
    let chatId: string;

    it('creates the chat with both participants, the first message and the quote dates', async () => {
      const quote = await f.newQuote();
      const res = await request(server())
        .post('/api/v1/ordinaries/chats')
        .set(T())
        .field('unit_id', f.unitId)
        .field('message', 'Is it free?')
        .field('reservation_details', quote);
      expect(res.status).toBe(200);
      expect(res.body.message).toBe('ok');
      chatId = res.body.data.id;

      const participants = await f.prisma.chatParticipant.findMany({
        where: { chatId },
      });
      expect(participants.map((p) => p.participantId).sort()).toEqual(
        [f.owner.id, f.tenant.id].sort(),
      );
      const link = await f.prisma.unitsChat.findFirstOrThrow({
        where: { chatId },
      });
      expect(link.reservationPriceId).toBe(quote);
      expect(link.from?.toISOString()).toBe('2030-04-30T21:00:00.000Z');

      const [event] = published(CHAT_EVENTS.messageSent);
      expect(event.channel).toBe(conversationChannel(chatId));
      expect(event.payload).toMatchObject({
        conversation_id: chatId,
        message: {
          message: 'Is it free?',
          chat_participant_table_id: f.tenant.id,
        },
      });
    });

    it('reuses the chat for the same tenant and owner', async () => {
      const res = await request(server())
        .post('/api/v1/ordinaries/chats')
        .set(T())
        .field('unit_id', f.unitId)
        .field('reservation_details', await f.newQuote());
      expect(res.body.data.id).toBe(chatId);
      expect(await f.prisma.message.count({ where: { chatId } })).toBe(2);
    });

    it('rejects a missing field in the 400 message style', async () => {
      const res = await request(server())
        .post('/api/v1/ordinaries/chats')
        .set(T())
        .send({});
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('The unit id field is required.');
    });

    it('rejects an unknown unit and a quote that is expired, foreign or for another unit', async () => {
      const quote = await f.newQuote();
      const post = (body: Record<string, string>) =>
        request(server()).post('/api/v1/ordinaries/chats').set(T()).send(body);
      expect(
        (await post({ unit_id: '1', reservation_details: quote })).status,
      ).toBe(400);

      const expired = await f.newQuote();
      await f.prisma.reservationPrice.update({
        where: { id: expired },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      const foreign = await f.newQuote();
      await f.prisma.reservationPrice.update({
        where: { id: foreign },
        data: { ownerId: f.outsider.id, ownerType: f.outsider.type },
      });
      const other = await f.newQuote({
        details_unit_prices: [{ unit_id: f.owner.id }],
      });
      for (const id of [expired, foreign, other]) {
        const res = await post({ unit_id: f.unitId, reservation_details: id });
        expect(res.status).toBe(400);
        expect(res.body.message).toBe(
          'The selected reservation details is invalid.',
        );
      }
    });

    it('does not let business or admin tokens in', async () => {
      const res = await request(server())
        .post('/api/v1/ordinaries/chats')
        .set(f.owner.headers)
        .send({});
      expect(res.status).toBe(401);
    });
  });

  describe('chat flow', () => {
    let chatId: string;
    let ownerMessageId: string;

    beforeAll(async () => {
      chatId = await seedChat(
        f,
        [f.owner, f.tenant],
        [{ from: f.owner, text: 'Welcome' }],
      );
      ownerMessageId = (
        await f.prisma.message.findFirstOrThrow({ where: { chatId } })
      ).id;
      await f.prisma.unitsChat.create({
        data: { chatId, unitId: f.unitId, messageId: ownerMessageId },
      });
    });

    it('lists own chats in the custom paginator shape and as a plain array for per_page=0', async () => {
      const res = await request(server())
        .get('/api/v1/ordinaries/chats')
        .set(T());
      expect(res.status).toBe(200);
      expect(Object.keys(res.body.data).sort()).toEqual(
        [
          'current_page',
          'data',
          'first_page_url',
          'from',
          'last_page',
          'last_page_url',
          'next_page_url',
          'per_page',
          'prev_page_url',
          'to',
          'total',
        ].sort(),
      );
      expect(res.body.data.per_page).toBe(8);
      const chat = res.body.data.data.find(
        (c: { id: string }) => c.id === chatId,
      );
      expect(chat.unread_messages_count).toBe(1);
      expect(chat.last_message.message).toBe('Welcome');
      expect(chat.last_message.sender.username).toBe('Chat Owner');
      expect(chat.units[0]).toMatchObject({
        title: 'Chat Unit',
        'main-image': null,
      });
      expect(chat.participants).toHaveLength(2);

      const all = await request(server())
        .get('/api/v1/ordinaries/chats?per_page=0')
        .set(T());
      expect(Array.isArray(all.body.data)).toBe(true);
    });

    it('filters by search and hides chats of others', async () => {
      const hit = await request(server())
        .get('/api/v1/ordinaries/chats?search=sunny')
        .set(T());
      expect(hit.body.data.data.map((c: { id: string }) => c.id)).toContain(
        chatId,
      );
      const miss = await request(server())
        .get('/api/v1/ordinaries/chats?search=zzzzqqq')
        .set(T());
      expect(miss.body.data.total).toBe(0);
      const outsider = await request(server())
        .get('/api/v1/ordinaries/chats')
        .set(f.outsider.headers);
      expect(outsider.body.data.total).toBe(0);
    });

    it('shows the messages, marks them read and publishes MessageRead', async () => {
      f.publisher.published.length = 0;
      const res = await request(server())
        .get(`/api/v1/ordinaries/chats/${chatId}`)
        .set(T());
      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(chatId);
      expect(res.body.data.messages).toHaveLength(1);
      expect(res.body.data.messages[0]).toMatchObject({
        id: ownerMessageId,
        message: 'Welcome',
        is_read: false,
      });
      expect(res.body.data.messages[0]).toHaveProperty('message_query');
      const [event] = published(CHAT_EVENTS.messageRead);
      expect(event.payload).toMatchObject({
        conversation_id: chatId,
        ids: [ownerMessageId],
        read_messages_count: 1,
      });
      const row = await f.prisma.message.findUniqueOrThrow({
        where: { id: ownerMessageId },
      });
      expect(row.isRead).toBe(true);
    });

    it('refuses an outsider with 403 and an unknown chat with 404', async () => {
      const outsider = await request(server())
        .get(`/api/v1/ordinaries/chats/${chatId}`)
        .set(f.outsider.headers);
      expect(outsider.status).toBe(403);
      const unknown = await request(server())
        .get('/api/v1/ordinaries/chats/00000000-0000-4000-8000-000000000000')
        .set(T());
      expect(unknown.status).toBe(404);
      expect(unknown.body.message).toBe('not found data');
    });

    it('sends a message, records the reply time and publishes MessageSent', async () => {
      f.publisher.published.length = 0;
      await f.prisma.message.update({
        where: { id: ownerMessageId },
        data: { responseTime: null },
      });
      const res = await request(server())
        .post('/api/v1/ordinaries/chats/send')
        .set(T())
        .send({ chat_id: chatId, message: 'Thanks' });
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ chat_id: chatId, message: 'Thanks' });
      const replied = await f.prisma.message.findUniqueOrThrow({
        where: { id: ownerMessageId },
      });
      expect(replied.responseTime).not.toBeNull();
      const tenant = await f.prisma.userOrdinary.findUniqueOrThrow({
        where: { id: f.tenant.id },
      });
      expect(tenant.responseDuration).not.toBeNull();
      const [event] = published(CHAT_EVENTS.messageSent);
      expect(event.payload).toMatchObject({
        conversation_id: chatId,
        message: { message: 'Thanks' },
      });
    });

    it('sends an image and stores it', async () => {
      const png = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64',
      );
      const res = await request(server())
        .post('/api/v1/ordinaries/chats/send')
        .set(T())
        .field('chat_id', chatId)
        .attach('media', png, { filename: 'p.png', contentType: 'image/png' });
      expect(res.status).toBe(200);
      const saved = await f.prisma.message.findFirstOrThrow({
        where: { chatId, media: { not: null } },
      });
      expect(saved.media).toContain('images/Chat');
    });

    it('validates sending: message or media, chat exists, participant only', async () => {
      const post = (who: Record<string, string>, body: object) =>
        request(server())
          .post('/api/v1/ordinaries/chats/send')
          .set(who)
          .send(body);
      expect((await post(T(), { chat_id: chatId })).status).toBe(400);
      const unknown = await post(T(), {
        chat_id: '00000000-0000-4000-8000-000000000000',
        message: 'x',
      });
      expect(unknown.status).toBe(400);
      const outsider = await post(f.outsider.headers, {
        chat_id: chatId,
        message: 'x',
      });
      expect(outsider.status).toBe(403);
    });

    it('publishes typing for participants only', async () => {
      f.publisher.published.length = 0;
      const body = {
        chat_id: chatId,
        chat_participant: f.owner.id,
        is_typing: true,
      };
      const res = await request(server())
        .post('/api/v1/ordinaries/chats/typing')
        .set(T())
        .send(body);
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(published(CHAT_EVENTS.typingStatusUpdated)[0].payload).toEqual({
        user_id: f.tenant.id,
        is_typing: true,
        conversation_id: chatId,
      });
      const outsider = await request(server())
        .post('/api/v1/ordinaries/chats/typing')
        .set(f.outsider.headers)
        .send(body);
      expect(outsider.status).toBe(403);
    });

    it('marks given messages read and validates ids', async () => {
      const m = await f.prisma.message.create({
        data: {
          chatId,
          message: 'later',
          senderId: f.owner.id,
          senderType: f.owner.type,
        },
      });
      f.publisher.published.length = 0;
      const res = await request(server())
        .post(`/api/v1/ordinaries/chats/${chatId}/read`)
        .set(T())
        .send({ ids: [m.id] });
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ ids: [m.id], chat_id: chatId });
      expect(published(CHAT_EVENTS.messageRead)[0].payload).toMatchObject({
        ids: [m.id],
        read_messages_count: 1,
      });
      const bad = await request(server())
        .post(`/api/v1/ordinaries/chats/${chatId}/read`)
        .set(T())
        .send({ ids: ['00000000-0000-4000-8000-000000000000'] });
      expect(bad.status).toBe(400);
      expect(bad.body.message).toBe('The selected ids is invalid.');
    });

    it('updateReadStatus touches only this chat', async () => {
      const otherChat = await seedChat(
        f,
        [f.owner, f.tenant],
        [{ from: f.owner, text: 'other' }],
      );
      await f.prisma.message.create({
        data: {
          chatId,
          message: 'new',
          senderId: f.owner.id,
          senderType: f.owner.type,
        },
      });
      const res = await request(server())
        .put(`/api/v1/ordinaries/chats/${chatId}/updateReadStatus`)
        .set(T());
      expect(res.status).toBe(200);
      expect(res.body.data).toBe(true);
      const untouched = await f.prisma.message.findFirstOrThrow({
        where: { chatId: otherChat },
      });
      expect(untouched.isRead).toBe(false);
    });

    it('deletes a chat for participants only', async () => {
      const outsider = await request(server())
        .delete(`/api/v1/ordinaries/chats/${chatId}`)
        .set(f.outsider.headers);
      expect(outsider.status).toBe(403);
      const res = await request(server())
        .delete(`/api/v1/ordinaries/chats/${chatId}`)
        .set(T());
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      const gone = await request(server())
        .get(`/api/v1/ordinaries/chats/${chatId}`)
        .set(T());
      expect(gone.status).toBe(404);
    });
  });

  it('keeps a publish failure from failing the request', async () => {
    const chatId = await seedChat(f, [f.owner, f.tenant]);
    const spy = jest
      .spyOn(f.publisher, 'publish')
      .mockRejectedValueOnce(new Error('pusher down'));
    const res = await request(server())
      .post('/api/v1/ordinaries/chats/send')
      .set(T())
      .send({ chat_id: chatId, message: 'still saved' });
    spy.mockRestore();
    expect(res.status).toBe(200);
    expect(await f.prisma.message.count({ where: { chatId } })).toBe(1);
  });
});
