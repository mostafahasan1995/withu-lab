import "server-only";
import { readSession } from "@withu/auth";
import type { Locale } from "@withu/i18n";
import { cache } from "react";
import { api, sessionConfig } from "@/lib/auth";
import { getData, type Client } from "@/lib/business/data";
import { isRow, num, toBookingFull, totalOf } from "@/lib/business/map";
import { isUuid, PER_PAGE } from "@/lib/business/query";
import type { BookingFilters, BookingFullResult } from "@/lib/business/types";
import { myBookingRowsOf, myBookingsQuery, type MyBookingsResult } from "./bookings";
import { toMyProfile, type MyProfile } from "./profile";
import {
  myReviewsPageOf,
  myReviewsQuery,
  type MyReviewFilters,
  type MyReviewsResult,
} from "./reviews";

/**
 * Reads of the user dashboard, with the signed-in ordinary user's token: the backend only ever
 * returns this user's own bookings, reviews and profile (routes in ./bookings.ts, ./reviews.ts and
 * ./profile.ts). A failing backend shows the error state, never sample data.
 */

export const RESERVATIONS = "/api/v1/ordinaries/reservation";
export const PROFILE = "/api/v1/ordinaries/showProfileUserOrdinary";
export const UPDATE_PROFILE = "/api/v1/ordinaries/updateProfileUserOrdinary";

/** Backend client with the user's token, or null without an ordinary session. */
export const ordinaryClient = cache(async (locale: Locale): Promise<Client | null> => {
  const session = await readSession(sessionConfig());
  return session?.actor === "ordinary" ? api(locale, session.accessToken) : null;
});

const int = (v: unknown, fallback: number) => {
  const n = num(v);
  return n !== null && n > 0 ? n : fallback;
};

/** The user's bookings page (`?q=&status=&page=`). */
export async function getMyBookings(locale: Locale, f: BookingFilters): Promise<MyBookingsResult> {
  const client = await ordinaryClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, RESERVATIONS, myBookingsQuery(f, PER_PAGE));
  if (!result.ok || !isRow(result.data)) return { state: "error" };
  const rows = myBookingRowsOf(result.data, locale);
  return {
    state: "ok",
    rows,
    total: totalOf(result.data) ?? rows.length,
    page: int(result.data.current_page, f.page),
    lastPage: int(result.data.last_page, 1),
    perPage: int(result.data.per_page, PER_PAGE),
  };
}

/**
 * One of the user's bookings (the expanded card and the details page); another user's booking
 * is "not found" (the backend answers 404). The lessor's private notes are not shown to the guest.
 * Cached per request.
 */
export const getMyBooking = cache(
  async (locale: Locale, id: string): Promise<BookingFullResult> => {
    if (!isUuid(id)) return { state: "not_found" };
    const client = await ordinaryClient(locale);
    if (!client) return { state: "error" };
    const result = await getData(client, `${RESERVATIONS}/${id}`, "");
    if (!result.ok) return { state: result.status === 404 ? "not_found" : "error" };
    const booking = isRow(result.data) ? toBookingFull(result.data, locale) : null;
    return booking ? { state: "ok", booking: { ...booking, notes: [] } } : { state: "not_found" };
  },
);

export async function getMyReviews(locale: Locale, f: MyReviewFilters): Promise<MyReviewsResult> {
  const client = await ordinaryClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, "/api/v1/ordinaries/review", myReviewsQuery(f));
  const page = result.ok ? myReviewsPageOf(result.data, locale) : null;
  return page ? { state: "ok", ...page } : { state: "error" };
}

export type MyProfileResult = { state: "ok"; profile: MyProfile } | { state: "error" };

/** The user's own profile. Cached per request. */
export const getMyProfile = cache(async (locale: Locale): Promise<MyProfileResult> => {
  const client = await ordinaryClient(locale);
  if (!client) return { state: "error" };
  const result = await getData(client, PROFILE, "");
  const profile = result.ok ? toMyProfile(result.data) : null;
  return profile ? { state: "ok", profile } : { state: "error" };
});
