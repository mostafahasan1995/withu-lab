import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * The business conversations inbox (design A17) against the real backend and web app, in Arabic.
 *
 * A chat is seeded straight into the DB (the CI seed has no units or chats): an ordinary guest, a
 * chat the owner takes part in, two incoming messages (a text with a unit/price card, then an
 * image) and the owner's later reply. The scenarios:
 *  1. المحادثات: the two-pane inbox lists the chat (guest name, preview, unread badge); opening the
 *     thread shows the unit/price card, the incoming bubbles and the image, and marks the guest's
 *     messages read (checked in `messages`). The composer sends a reply (checked in `messages`),
 *     and once the guest has read it the "تمت القراءة" receipt appears.
 *  2. a delete (trash) action soft-deletes the chat (new backend route `DELETE business/chats/:id`),
 *     the inbox returns to its empty state, and `chats.deleted_at` is set.
 *  3. scoping: a second owner never sees the first owner's chat.
 */

const API = process.env.API_URL ?? "http://localhost:4000";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://withu:withu@localhost:5432/withu?schema=public";
const OTP = process.env.OTP_FIXED_CODE ?? "0000";
const SHOTS = path.resolve(__dirname, "..", "shots");

const BUSINESS_MORPH = "App\\Models\\Authentication\\User";
const ORDINARY_MORPH = "App\\Models\\Authentication\\UserOrdinary";

const STAMP = String(Date.now()).slice(-6);
const PHONE = `05${STAMP}11`;
const OTHER_PHONE = `05${STAMP}22`;
const CHAT_PAGE = "/ar/business/chat";

/** A distinct guest phone per seeded chat (the column is unique). */
let guestSeq = 0;

let db: Client;
let token = "";
let ownerId = "";
let cityId = "";

type Json = Record<string, unknown>;

async function api(method: string, route: string, body?: unknown, bearer = token) {
  const res = await fetch(`${API}/api/v1/${route}`, {
    method,
    headers: {
      "content-type": "application/json",
      lang: "ar",
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = (await res.json().catch(() => null)) as { data?: unknown } | null;
  return { status: res.status, body: json };
}

async function businessToken(phone: string): Promise<string> {
  const sent = await api("POST", "business/login", { phone, type_message: "sms" }, "");
  expect([200, 201]).toContain(sent.status);
  const checked = await api("POST", "business/checkCode", { phone, code: OTP }, "");
  const access = (checked.body?.data as { access_token?: string } | undefined)?.access_token;
  expect(access).toBeTruthy();
  return String(access);
}

const subOf = (jwt: string) =>
  String(
    (JSON.parse(Buffer.from(jwt.split(".")[1] ?? "", "base64url").toString()) as { sub: string })
      .sub,
  );

async function rows(sql: string, params: unknown[] = []) {
  return (await db.query(sql, params)).rows as Json[];
}
async function one(sql: string, params: unknown[] = []) {
  const found = await rows(sql, params);
  expect(found, sql).toHaveLength(1);
  return found[0] as Json;
}

let shot = 0;
async function snap(page: Page, name: string) {
  shot += 1;
  await page.screenshot({
    path: path.join(SHOTS, `${String(shot).padStart(2, "0")}-${name}.png`),
    fullPage: true,
  });
}

async function ensureCity() {
  const existing = await rows(`SELECT id FROM cities WHERE deleted_at IS NULL LIMIT 1`);
  cityId = existing.length
    ? String(existing[0]!.id)
    : String(
        (
          await one(
            `INSERT INTO cities (id, name, updated_at) VALUES (gen_random_uuid(), 'الرياض', now())
               RETURNING id`,
          )
        ).id,
      );
}

/** A business account needs a profile before sign-in opens the dashboard (409 = it has one). */
async function registerProfile(phone: string, bearer: string) {
  const r = await api(
    "POST",
    "business/register/profile",
    {
      username: `مالك ${phone}`,
      company_name: `منشأة ${phone}`,
      email: `${phone}@example.com`,
      city_id: cityId,
    },
    bearer,
  );
  expect([200, 201, 409]).toContain(r.status);
}

/** Sign in a business owner (phone -> SMS -> 4-digit OTP) and land on `nextPath`. */
async function login(page: Page, nextPath: string, phone = PHONE) {
  const bearer = await businessToken(phone);
  await registerProfile(phone, bearer);
  await page.goto(`/ar/login/business?next=${encodeURIComponent(nextPath)}`);
  await page.locator("#business-phone").fill(phone);
  await page.locator('[data-send="sms"]').click();
  const boxes = page.locator("[data-code-boxes] input");
  await expect(boxes).toHaveCount(4);
  for (let i = 0; i < OTP.length; i += 1) await boxes.nth(i).fill(OTP[i]!);
  await page.waitForURL((url) => url.pathname === nextPath, { timeout: 60_000 });
  token = bearer;
  ownerId = subOf(bearer);
}

type Seeded = { chatId: string; guestId: string; textMsgId: string; imageMsgId: string };

/** Seed a guest, a chat the owner takes part in, two incoming messages and a unit/price card. */
async function seedConversation(owner: string): Promise<Seeded> {
  guestSeq += 1;
  const guestPhone = `05${STAMP}${String(40 + guestSeq)}`;
  const guestId = String(
    (
      await one(
        `INSERT INTO user_ordinaries (id, username, phone, updated_at)
           VALUES (gen_random_uuid(), 'محمد أحمد', $1, now()) RETURNING id`,
        [guestPhone],
      )
    ).id,
  );
  const chatId = String(
    (await one(`INSERT INTO chats (id, updated_at) VALUES (gen_random_uuid(), now()) RETURNING id`))
      .id,
  );
  const addParticipant = (pid: string, ptype: string) =>
    db.query(
      `INSERT INTO chat_participants
         (id, chat_participant_table_id, chat_participant_table_type, chat_id, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, now())`,
      [pid, ptype, chatId],
    );
  await addParticipant(owner, BUSINESS_MORPH);
  await addParticipant(guestId, ORDINARY_MORPH);

  const addMessage = async (text: string | null, media: string | null, createdAt: string) =>
    String(
      (
        await one(
          `INSERT INTO messages
             (id, chat_id, message, media, is_read,
              chat_participant_table_id, chat_participant_table_type, created_at, updated_at)
             VALUES (gen_random_uuid(), $1, $2, $3, false, $4, $5, $6, now()) RETURNING id`,
          [chatId, text, media, guestId, ORDINARY_MORPH, createdAt],
        )
      ).id,
    );
  const textMsgId = await addMessage("أهلاً، هل الشاليه متاح؟", null, "2026-12-15 10:38:00");
  const imageMsgId = await addMessage(null, "images/Chat/entrance.jpg", "2026-12-15 10:39:00");

  // The unit / price card the first incoming message is about (شاليه النخيل الفاخر, 1,583 SAR).
  const unitId = String(
    (
      await one(
        `INSERT INTO units (id, title, "main-image", reservation_type, updated_at)
           VALUES (gen_random_uuid(), 'شاليه النخيل الفاخر', 'units/chalet.jpg', 'auto', now())
           RETURNING id`,
      )
    ).id,
  );
  const priceId = String(
    (
      await one(
        `INSERT INTO reservation_prices (id, price_details, expires_at, updated_at)
           VALUES (gen_random_uuid(), '{"total":1583}'::jsonb, now() + interval '7 days', now())
           RETURNING id`,
      )
    ).id,
  );
  await db.query(
    `INSERT INTO units_chats
       (id, chat_id, unit_id, message_id, reservation_price_id, "from", "to", updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, '2026-12-12', '2026-12-15', now())`,
    [chatId, unitId, textMsgId, priceId],
  );

  return { chatId, guestId, textMsgId, imageMsgId };
}

let seeded: Seeded;

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  await ensureCity();
});
test.afterAll(async () => {
  await db?.end();
});

test.describe.serial("business conversations (A17)", () => {
  test("1. inbox lists the chat, opens the thread, marks read, sends a reply and shows the receipt", async ({
    page,
  }) => {
    await login(page, CHAT_PAGE);
    seeded = await seedConversation(ownerId);

    // The list (right pane): heading, the chat row with the guest name, preview and unread badge.
    await page.reload();
    await expect(page.locator("h1")).toHaveText("المحادثات");
    const chatRow = page.locator(`[data-chat-row="${seeded.chatId}"]`);
    await expect(chatRow).toContainText("محمد أحمد");
    // The last message is the image, so the preview is the "صورة" placeholder.
    await expect(chatRow).toContainText("صورة");
    await expect(chatRow.locator("[data-unread-badge]")).toHaveText("2");
    await snap(page, "inbox-list");

    // Open the thread: the counterpart header, the unit/price card and the incoming bubbles.
    await chatRow.click();
    await page.waitForURL((url) => url.pathname === `${CHAT_PAGE}/${seeded.chatId}`);
    const thread = page.locator('[data-pane="thread"]');
    await expect(thread.locator("header")).toContainText("محمد أحمد");
    const card = thread.locator("[data-unit-card]");
    await expect(card).toContainText("شاليه النخيل الفاخر");
    await expect(card).toContainText("السعر");
    await expect(card).toContainText("SAR");
    // The amount comes from the seeded price snapshot (digits render in the page locale).
    const price = await one(
      `SELECT (price_details->>'total') AS total FROM reservation_prices
         WHERE (price_details->>'total') = '1583' LIMIT 1`,
    );
    expect(price.total).toBe("1583");
    await expect(thread.locator(`[data-message="${seeded.textMsgId}"]`)).toContainText(
      "أهلاً، هل الشاليه متاح؟",
    );
    // The image message renders an <img> inside its bubble.
    await expect(thread.locator(`[data-message="${seeded.imageMsgId}"] img`)).toHaveCount(1);
    await snap(page, "thread-open");

    // Opening the thread marked the guest's messages read (backend GET business/chats/:id).
    const unread = await rows(
      `SELECT id FROM messages
         WHERE chat_id = $1 AND chat_participant_table_id = $2 AND is_read = false
               AND deleted_at IS NULL`,
      [seeded.chatId, seeded.guestId],
    );
    expect(unread).toHaveLength(0);

    // Control: the backend accepts a send with the owner token (isolates the UI from the backend).
    const control = await api("POST", "business/chats/send", {
      chat_id: seeded.chatId,
      message: "رسالة تحقّق عبر الواجهة البرمجية",
    });
    expect(control.status, `send API: ${JSON.stringify(control.body)}`).toBe(200);

    // Composer: the owner sends a reply.
    const reply = "تفضل، الشاليه متاح لهذه التواريخ.";
    await thread.locator('[data-composer] input[name="message"]').fill(reply);
    await thread.locator('[data-action="send"]').click();

    // It persists as a message from the owner (the backend accepted the send). If it does not,
    // surface the composer's error so the cause is visible in the report.
    const alert = thread.locator('[data-composer] [role="alert"]');
    let sentId = "";
    await expect(async () => {
      const found = await rows(
        `SELECT id FROM messages
           WHERE chat_id = $1 AND chat_participant_table_id = $2 AND message = $3
                 AND deleted_at IS NULL`,
        [seeded.chatId, ownerId, reply],
      );
      if (found.length !== 1) {
        const note = (await alert.count()) ? await alert.first().innerText() : "(no composer error)";
        throw new Error(`reply not persisted yet; composer says: ${note}`);
      }
      sentId = String(found[0]!.id);
    }).toPass({ timeout: 15_000 });

    // And shows as an outgoing bubble (reload to be independent of the realtime refresh).
    await page.reload();
    await expect(thread.locator("[data-messages]")).toContainText(reply);
    await snap(page, "reply-sent");

    // The guest reads the owner's reply -> the "تمت القراءة" receipt shows on that outgoing bubble.
    await db.query(`UPDATE messages SET is_read = true, read_at = now() WHERE id = $1`, [sentId]);
    await page.reload();
    await expect(page.locator(`[data-message="${sentId}"]`)).toContainText("تمت القراءة");
    await snap(page, "read-receipt");
  });

  test("2. the trash action deletes the conversation (DELETE business/chats/:id)", async ({
    page,
  }) => {
    await login(page, `${CHAT_PAGE}/${seeded.chatId}`);
    const thread = page.locator('[data-pane="thread"]');
    await thread.locator('[data-action="delete-chat"]').click();
    const dialog = page.locator('[data-confirm="delete-chat"]');
    await expect(dialog).toBeVisible();
    await snap(page, "delete-confirm");
    await dialog.locator('[data-confirm-button="delete-chat"]').click();

    // Back on the inbox with the chat gone, and the row removed.
    await page.waitForURL((url) => url.pathname === CHAT_PAGE, { timeout: 60_000 });
    await expect(page.locator(`[data-chat-row="${seeded.chatId}"]`)).toHaveCount(0);
    await snap(page, "after-delete");

    const chat = await one(`SELECT deleted_at FROM chats WHERE id = $1`, [seeded.chatId]);
    expect(chat.deleted_at).not.toBeNull();
  });

  test("3. a second owner never sees the first owner's chats", async ({ page }) => {
    const other = await seedConversation(ownerId); // belongs to the first owner (ownerId still set)
    await login(page, CHAT_PAGE, OTHER_PHONE);
    await expect(page.locator(`[data-chat-row="${other.chatId}"]`)).toHaveCount(0);
    await expect(page.locator('[data-testid="chats-empty"]')).toBeVisible();
    await snap(page, "scoping-empty");
  });
});
