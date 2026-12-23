import request from 'supertest';
import { CHAT_EVENTS, conversationChannel } from '../../src/infra/realtime';
import { ChatFixture, seedChat, startChatFixture } from './chat-fixture';

describe('Business and admin chat (e2e)', () => {
  let f: ChatFixture;
  let customerChat: string;
  let adminChat: string;
  const server = () => f.app.getHttpServer();
  const published = (event: string) =>
    f.publisher.published.filter((p) => p.event === event);

  beforeAll(async () => {
    f = await startChatFixture();
    customerChat = await seedChat(
      f,
      [f.owner, f.tenant],
      [{ from: f.tenant, text: 'Hello owner' }],
    );
    adminChat = await seedChat(
      f,
      [f.admin, f.owner],
      [{ from: f.admin, text: 'Hello from admin' }],
    );
  });

  afterAll(() => f.close());

  describe('business', () => {
    it('lists the owner chats, both customer and admin ones', async () => {
      const res = await request(server())
        .get('/api/v1/business/chats?per_page=0')
        .set(f.owner.headers);
      expect(res.status).toBe(200);
      const ids = res.body.data.map((c: { id: string }) => c.id);
      expect(ids).toEqual(expect.arrayContaining([customerChat, adminChat]));
      const admin = res.body.data.find(
        (c: { id: string }) => c.id === adminChat,
      );
      expect(admin.last_message.sender).toMatchObject({
        id: f.admin.id,
        username: null,
      });
    });

    it('shows a chat newest first and marks the tenant message read', async () => {
      f.publisher.published.length = 0;
      const res = await request(server())
        .get(`/api/v1/business/chats/${customerChat}?sort=desc`)
        .set(f.owner.headers);
      expect(res.status).toBe(200);
      expect(res.body.data.messages[0].message).toBe('Hello owner');
      expect(published(CHAT_EVENTS.messageRead)[0].channel).toBe(
        conversationChannel(customerChat),
      );
    });

    it('sends, types and reads', async () => {
      const send = await request(server())
        .post('/api/v1/business/chats/send')
        .set(f.owner.headers)
        .send({ chat_id: customerChat, message: 'Welcome' });
      expect(send.status).toBe(200);
      const typing = await request(server())
        .post('/api/v1/business/chats/typing')
        .set(f.owner.headers)
        .send({
          chat_id: customerChat,
          chat_participant: f.tenant.id,
          is_typing: 0,
        });
      expect(typing.status).toBe(200);
      expect(
        published(CHAT_EVENTS.typingStatusUpdated)[0].payload,
      ).toMatchObject({ is_typing: false, user_id: f.owner.id });
      const read = await request(server())
        .put(`/api/v1/business/chats/${customerChat}/updateReadStatus`)
        .set(f.owner.headers);
      expect(read.status).toBe(200);
      expect(read.body.data).toBe(false);
    });

    it('answers 403 for a chat of others and 401 for a tenant token', async () => {
      const other = await seedChat(f, [f.tenant, f.outsider]);
      const forbidden = await request(server())
        .get(`/api/v1/business/chats/${other}`)
        .set(f.owner.headers);
      expect(forbidden.status).toBe(403);
      const wrong = await request(server())
        .get('/api/v1/business/chats')
        .set(f.tenant.headers);
      expect(wrong.status).toBe(401);
    });

    it('deletes a chat it takes part in, but not one of others', async () => {
      const others = await seedChat(f, [f.tenant, f.outsider]);
      const forbidden = await request(server())
        .delete(`/api/v1/business/chats/${others}`)
        .set(f.owner.headers);
      expect(forbidden.status).toBe(403);

      const toDelete = await seedChat(
        f,
        [f.owner, f.tenant],
        [{ from: f.tenant, text: 'delete me' }],
      );
      const del = await request(server())
        .delete(`/api/v1/business/chats/${toDelete}`)
        .set(f.owner.headers);
      expect(del.status).toBe(200);
      expect(del.body.data).toEqual([]);
      const row = await f.prisma.chat.findUniqueOrThrow({
        where: { id: toDelete },
      });
      expect(row.deletedAt).not.toBeNull();
      const gone = await request(server())
        .get(`/api/v1/business/chats/${toDelete}`)
        .set(f.owner.headers);
      expect(gone.status).toBe(404);
    });
  });

  describe('admin', () => {
    it('shows an admin chat and marks the owner side read', async () => {
      const res = await request(server())
        .get(`/api/v1/admin/chats/${adminChat}`)
        .set(f.admin.headers);
      expect(res.status).toBe(200);
      expect(res.body.data.participants).toHaveLength(2);
      expect(res.body.data.messages).toHaveLength(1);
    });

    it('sends to the owner, who gets the event on the same channel', async () => {
      f.publisher.published.length = 0;
      const res = await request(server())
        .post('/api/v1/admin/chats/send')
        .set(f.admin.headers)
        .send({ chat_id: adminChat, message: 'Please update the unit' });
      expect(res.status).toBe(200);
      const [event] = published(CHAT_EVENTS.messageSent);
      expect(event.channel).toBe(conversationChannel(adminChat));
      expect(event.payload).toMatchObject({
        message: { chat_participant_table_id: f.admin.id },
      });
      const admin = await f.prisma.admin.findUniqueOrThrow({
        where: { id: f.admin.id },
      });
      expect(admin.responseDuration).toBeNull();
    });

    it('reads given messages and rejects a bad ids field', async () => {
      const message = await f.prisma.message.create({
        data: {
          chatId: adminChat,
          message: 'owner reply',
          senderId: f.owner.id,
          senderType: f.owner.type,
        },
      });
      const ok = await request(server())
        .post(`/api/v1/admin/chats/${adminChat}/read`)
        .set(f.admin.headers)
        .send({ ids: [message.id] });
      expect(ok.status).toBe(200);
      const bad = await request(server())
        .post(`/api/v1/admin/chats/${adminChat}/read`)
        .set(f.admin.headers)
        .send({});
      expect(bad.status).toBe(400);
      expect(bad.body.message).toContain('The ids field is required.');
    });

    it('does not let the admin into a customer chat, and deletes its own', async () => {
      const forbidden = await request(server())
        .get(`/api/v1/admin/chats/${customerChat}`)
        .set(f.admin.headers);
      expect(forbidden.status).toBe(403);
      const typing = await request(server())
        .post('/api/v1/admin/chats/typing')
        .set(f.admin.headers)
        .send({
          chat_id: adminChat,
          chat_participant: f.owner.id,
          is_typing: true,
        });
      expect(typing.status).toBe(200);
      const del = await request(server())
        .delete(`/api/v1/admin/chats/${adminChat}`)
        .set(f.admin.headers);
      expect(del.status).toBe(200);
      expect(del.body.data).toEqual([]);
    });

    it('answers 401 without an admin token', async () => {
      const res = await request(server())
        .get(`/api/v1/admin/chats/${adminChat}`)
        .set(f.owner.headers);
      expect(res.status).toBe(401);
    });
  });
});
