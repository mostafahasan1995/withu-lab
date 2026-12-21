/** Backend rows of the HR pay-adjustment lists (withunew-back src/hr), as the API answers them. */

export const EMPLOYEE_ID = "5b8f0a52-3d4e-4f6a-9b1c-2d3e4f5a6b7c";
export const EMPLOYEE_2_ID = "6c9a1b63-4e5f-4a7b-8c2d-3e4f5a6b7c8d";
export const BONUS_ID = "7d0b2c74-5f6a-4b8c-9d3e-4f5a6b7c8d9e";
export const DEDUCTION_ID = "8e1c3d85-6a7b-4c9d-8e4f-5a6b7c8d9e0f";
export const ADVANCE_ID = "9f2d4e96-7b8c-4d0e-9f5a-6b7c8d9e0f1a";

export const backendEmployee = (over: Record<string, unknown> = {}) => ({
  id: EMPLOYEE_ID,
  unique_id: "000001",
  user_id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  employee_name: "ahmad",
  first_name: "سالم",
  last_name: "سليم",
  job_title: "مساعد مشرف عقاري",
  mobile_number: "966550611111",
  employee_type_id: "1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e",
  ...over,
});

export const backendBonus = (over: Record<string, unknown> = {}) => ({
  id: BONUS_ID,
  unique_id: "BNS000010",
  date: "2026-04-24",
  type: "awarding",
  user_id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  employee_id: EMPLOYEE_ID,
  value: "10.00",
  description: "عمل اضافي",
  created_at: "2026-04-24T08:00:00.000000Z",
  updated_at: "2026-04-24T08:00:00.000000Z",
  employee: { ...backendEmployee(), employee_type: { id: "x", name: "y" } },
  ...over,
});

export const backendDeduction = (over: Record<string, unknown> = {}) => ({
  ...backendBonus(),
  id: DEDUCTION_ID,
  unique_id: "000010",
  type: "violation_system",
  description: "اختبار",
  ...over,
});

export const backendAdvance = (over: Record<string, unknown> = {}) => ({
  id: ADVANCE_ID,
  unique_id: "000010",
  user_id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  employee_id: EMPLOYEE_ID,
  employee_name: "ahmad",
  job_name: "مساعد مشرف عقاري",
  phone: "966598737583",
  advance_amount: "100.00",
  discount_amount: "10.00",
  date: "2026-04-24",
  start_date: "2026-05-01",
  end_date: "2026-12-01",
  created_at: "2026-04-24T08:00:00.000000Z",
  updated_at: "2026-04-24T08:00:00.000000Z",
  ...over,
});
