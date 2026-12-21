/**
 * Shared constants and types of the chat composer — kept out of the "use server" actions file,
 * which may export only async functions. Imported by both the client composer and the server action.
 * The limits mirror the backend message rule (`mimes:jpg,jpeg,png,mp4,mov,avi,mkv|max:10240`); the
 * UI offers images only.
 */

export const MESSAGE_IMAGE_TYPES = ["image/jpeg", "image/png"] as const;
export const MESSAGE_IMAGE_ACCEPT = MESSAGE_IMAGE_TYPES.join(",");
export const MESSAGE_MAX_BYTES = 10 * 1024 * 1024;
export const MESSAGE_MAX = 65_535;

export type SendError = "empty" | "too_big" | "type" | "session" | "backend";
export type SendState = { ok: boolean; error?: SendError; seq: number };

/** The first broken image rule, or null. */
export function imageProblem(file: File): "type" | "too_big" | null {
  if (!(MESSAGE_IMAGE_TYPES as readonly string[]).includes(file.type)) return "type";
  if (file.size > MESSAGE_MAX_BYTES) return "too_big";
  return null;
}
