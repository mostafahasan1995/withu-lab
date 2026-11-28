import request from 'supertest';
import { RealtimeHub } from '../../src/infra/realtime';
import {
  ChatFixture,
  Person,
  seedChat,
  startChatFixture,
} from './chat-fixture';

describe('Realtime stream (e2e)', () => {
  let f: ChatFixture;
  let chatId: string;
  let adminChatId: string;
  let baseUrl: string;
  const server = () => f.app.getHttpServer();
  const open = (who: Person | null, channels: string) =>
    request(server())
      .get('/api/v1/realtime/stream')
      .set(who?.headers ?? {})
      .query({ channels });

  beforeAll(async () => {
    f = await startChatFixture();
    chatId = await seedChat(f, [f.owner, f.tenant]);
    adminChatId = await seedChat(f, [f.admin, f.owner]);
    await f.app.listen(0);
    baseUrl = await f.app.getUrl();
  });

  afterAll(() => f.close());

  it.each([
    ['conversation of a participant', () => `private-conversation.${chatId}`],
    ['own user channel', () => `private-user.${f.tenant.id}`],
  ])('opens a stream for the %s', async (_name, channel) => {
    const controller = new AbortController();
    const res = await fetch(
      `${baseUrl}/api/v1/realtime/stream?channels=${channel()}`,
      { headers: f.tenant.headers, signal: controller.signal },
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    controller.abort();
  });

  it('delivers an event to the listening channel only', async () => {
    const controller = new AbortController();
    const res = await fetch(
      `${baseUrl}/api/v1/realtime/stream?channels=private-conversation.${chatId}`,
      { headers: f.tenant.headers, signal: controller.signal },
    );
    const hub = f.app.get(RealtimeHub);
    await hub.publish(`private-user.${f.owner.id}`, 'other', { n: 0 });
    await hub.publish(`private-conversation.${chatId}`, 'message', { n: 1 });

    const reader = (res.body as ReadableStream<Uint8Array>).getReader();
    const decoder = new TextDecoder();
    let text = '';
    while (!text.includes('"n":1')) {
      const { value, done } = await reader.read();
      if (done) break;
      text += decoder.decode(value);
    }
    controller.abort();

    expect(text).toContain('event: message');
    expect(text).toContain(
      JSON.stringify({
        channel: `private-conversation.${chatId}`,
        payload: { n: 1 },
      }),
    );
    expect(text).not.toContain('other');
  });

  it('lets the admin listen to an admin chat but not to a customer chat', async () => {
    const own = await fetch(
      `${baseUrl}/api/v1/realtime/stream?channels=private-conversation.${adminChatId}`,
      { headers: f.admin.headers, signal: AbortSignal.timeout(2000) },
    );
    expect(own.status).toBe(200);
    await own.body?.cancel();
    expect((await open(f.admin, `private-conversation.${chatId}`)).status).toBe(
      403,
    );
  });

  it('refuses an outsider, unknown chats, other users and other channel names', async () => {
    const outsider = await open(f.outsider, `private-conversation.${chatId}`);
    expect(outsider.status).toBe(403);
    expect(outsider.body.success).toBe(false);
    const unknown = `private-conversation.00000000-0000-4000-8000-000000000000`;
    expect((await open(f.tenant, unknown)).status).toBe(403);
    expect((await open(f.tenant, `private-user.${f.owner.id}`)).status).toBe(
      403,
    );
    expect((await open(f.tenant, `conversation.${chatId}`)).status).toBe(403);
    expect(
      (
        await open(
          f.tenant,
          `private-user.${f.tenant.id},private-conversation.${adminChatId}`,
        )
      ).status,
    ).toBe(403);
  });

  it('answers 401 without a token and 400 without channels', async () => {
    expect((await open(null, `private-user.${f.tenant.id}`)).status).toBe(401);
    const res = await request(server())
      .get('/api/v1/realtime/stream')
      .set(f.tenant.headers);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      message: 'The channels field is required.',
    });
  });
});
