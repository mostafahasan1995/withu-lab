/** Backend contract rows for the contracts tests (shaped like withunew-back `toApiRow`). */

export const CONTRACT_ID = "5b8f8a0e-3c1d-4a51-9a54-0d0e7a1c2b11";
export const CONTRACT_2_ID = "9d4c4c7e-6f43-4a3a-8c0b-58a2f3d1e902";

/** A contract as `GET /business/contract` serialises it. */
export const backendContract = (over: Record<string, unknown> = {}) => ({
  id: CONTRACT_ID,
  unique_id: "10",
  name: "سالم السالم",
  description: "شقة سكنية",
  active: true,
  content: "<p>عقد جديد مخصص للاختبار</p>",
  user_id: "0b6c0a62-1b0f-4e1a-8f63-2f4b8f0d7a10",
  created_at: "2026-11-30T10:00:00.000000Z",
  updated_at: "2026-11-30T10:00:00.000000Z",
  ...over,
});
