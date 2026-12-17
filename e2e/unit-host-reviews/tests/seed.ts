import {
  businessAccount,
  DAY,
  guestAccount,
  HOUR,
  type Account,
  type Json,
  mobile,
  one,
  rows,
} from "./helpers";

/**
 * The data of the scenarios. The accounts come from the normal OTP logins; the unit and the
 * bookings straight into the database (a booking cannot be made in the past through the API):
 *
 * - HOST (أحمد المضيف) with «شقة غير مفروشة» in الرياض - شارع العليا - العليا (the design's unit).
 * - GUEST (سالم السالم), the design's six cards, newest first:
 *   upcoming  confirmed, check-out in 5 days           no button
 *   waiting   pending request, in 10 days              no button
 *   finished  confirmed, check-out yesterday           «قيّم إقامتك» (scenario 1, Arabic)
 *   raced     confirmed, check-out 3 days ago          «قيّم إقامتك» (scenario 2, reviewed meanwhile: 409)
 *   second    confirmed, check-out 20 days ago         «قيّم إقامتك» (scenario 3, English on a phone)
 *   cancelled cancelled, check-out 2 days ago          no button
 *   All with the same host, so his review by GUEST is replaced each time (one row).
 * - OTHER guest with a finished booking of HOST: GUEST may not review it (404).
 */

export const HOST_NAME = "أحمد المضيف";
export const GUEST_NAME = "سالم السالم";
export const UNIT_TITLE = "شقة غير مفروشة";
export const ADDRESS = "الرياض-شارع العليا-العليا";

export type Bookings = Record<
  "upcoming" | "waiting" | "finished" | "raced" | "second" | "cancelled" | "theirs",
  string
>;
export type World = { host: Account; guest: Account; other: Account; unit: string; b: Bookings };

const uuid = async () => String((await one("SELECT gen_random_uuid() AS id")).id);

async function insert(table: string, values: Json): Promise<string> {
  const id = await uuid();
  const keys = Object.keys(values);
  const columns = ["id", ...keys.map((k) => `"${k}"`), "updated_at"];
  const params = ["$1", ...keys.map((_, i) => `$${i + 2}`), "now()"];
  await rows(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${params.join(", ")})`, [
    id,
    ...keys.map((k) => values[k]),
  ]);
  return id;
}

export async function seed(): Promise<World> {
  const host = await businessAccount(mobile("11"));
  const guest = await guestAccount(mobile("51"));
  const other = await guestAccount(mobile("52"));
  await rows("UPDATE users SET username = $2 WHERE id = $1", [host.id, HOST_NAME]);
  await rows("UPDATE user_ordinaries SET username = $2 WHERE id = $1", [guest.id, GUEST_NAME]);
  await rows("UPDATE user_ordinaries SET username = $2 WHERE id = $1", [other.id, "ضيف آخر"]);

  const property = await insert("properties", {
    name: "عمارة العليا",
    is_complete: true,
    user_id: host.id,
  });
  await insert("property_locations", {
    lat: "24.6900",
    lng: "46.6850",
    city: "الرياض",
    neighborhood: "العليا",
    street: "شارع العليا",
    zip_code: "12211",
    property_id: property,
  });
  const unit = await insert("units", {
    property_id: property,
    title: UNIT_TITLE,
    description: "شقة واسعة في حي العليا.",
    status: "active",
    accept_by_admin: "accepted",
    is_complete: true,
    reservation_status: "available",
    reservation_type: "auto",
    num_unit: "1",
    num_person_guest: 4,
    rating_details: JSON.stringify({ current_badge_code: 0 }),
    unit_category_id: await insert("unit_categories", { name: "شقق", description: "e2e" }),
    unit_type_id: await insert("unit_types", { name: "شقة", description: "e2e" }),
  });
  await insert("prices", { price: 200, type: "day", unit_id: unit });

  let order = 0;
  /** A 3-night booking of the unit whose check-out is `endsIn` ms from now (negative: past). */
  const booking = async (tenant: Account, status: string, endsIn: number) => {
    order += 1;
    const to = new Date(Date.now() + endsIn);
    const from = new Date(to.getTime() - 3 * DAY);
    const id = await insert("reservations", {
      property_id: property,
      user_id: host.id,
      user_ordinary_id: tenant.id,
      reservation_source: "with_u",
      rent_type: "day",
      num_days: 3,
      status,
      total_price: 200,
      final_price: 200,
      received_amount: status === "accept" ? 200 : 0,
      from,
      to,
      // Newest first in the list: the order below.
      created_at: new Date(Date.now() - order * HOUR),
    });
    await insert("reserved_units", { reservation_id: id, unit_id: unit, from, to });
    return id;
  };

  const b: Bookings = {
    upcoming: await booking(guest, "accept", 5 * DAY),
    waiting: await booking(guest, "pending", 10 * DAY),
    finished: await booking(guest, "accept", -1 * DAY),
    raced: await booking(guest, "accept", -3 * DAY),
    second: await booking(guest, "accept", -20 * DAY),
    cancelled: await booking(guest, "cancel", -2 * DAY),
    theirs: await booking(other, "accept", -1 * DAY),
  };
  return { host, guest, other, unit, b };
}
