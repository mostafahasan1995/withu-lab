/**
 * The optional video of the wizard. The backend stores it with `new_video` of
 * `PUT /business/unit/updateImages/:id` (no type rule there); the wizard keeps it to common
 * video types and under the server action limit (30 MB, next.config.ts), sent on its own.
 */

export const VIDEO_FIELD = "video";
export const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"] as const;
export const VIDEO_ACCEPT = VIDEO_TYPES.join(",");
export const VIDEO_MAX_BYTES = 25 * 1024 * 1024;

export type VideoProblem = "video_type" | "video_size";

export function videoProblem(file: { type: string; size: number }): VideoProblem | null {
  if (!(VIDEO_TYPES as readonly string[]).includes(file.type)) return "video_type";
  return file.size > VIDEO_MAX_BYTES ? "video_size" : null;
}
