import { isUuid } from "./query";

/**
 * Photos of the unit form: a cover (`coverImage`), new gallery photos (`images`, several) and the
 * gallery photos to remove (`removeImages`, their ids). The rules are the backend's
 * (withunew-back MediaService.assertUnitImage: JPEG/PNG/WebP up to 5 MB, 10 gallery photos per
 * request); the form checks them in the browser when JavaScript runs and the server action
 * checks them again. The photos go to `PUT /business/unit/updateImages/:id` as multipart:
 * `main-image`, `newImages[]` and `deleted_images[]` (ids of `images` rows).
 */

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** `accept` of the file inputs. */
export const PHOTO_ACCEPT = PHOTO_TYPES.join(",");
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTOS_PER_SAVE = 10;
/** All photos of one save; keeps the post under the server action limit (next.config.ts). */
export const PHOTOS_MAX_TOTAL_BYTES = 20 * 1024 * 1024;

export const PHOTO_FIELDS = {
  cover: "coverImage",
  photos: "images",
  remove: "removeImages",
} as const;

export type PhotoErrorCode = "photo_type" | "photo_size" | "photo_count" | "photo_total";

type FileLike = { name: string; size: number; type: string };

/**
 * Picked files only: an empty file input still posts one empty file, and its name and type vary
 * (a server action receives it as "undefined", application/octet-stream), so only a file with
 * content counts.
 */
export function pickedFiles<T extends FileLike>(files: T[]): T[] {
  return files.filter((file) => file.size > 0);
}

export const totalBytes = (files: FileLike[]) => files.reduce((sum, f) => sum + f.size, 0);

/** The first broken rule of the photos picked in one input, or null. */
export function photoProblem(files: FileLike[], max = PHOTOS_PER_SAVE): PhotoErrorCode | null {
  if (files.length > max) return "photo_count";
  if (files.some((f) => !(PHOTO_TYPES as readonly string[]).includes(f.type))) return "photo_type";
  if (files.some((f) => f.size > PHOTO_MAX_BYTES)) return "photo_size";
  return null;
}

export type UnitPhotosInput = { cover: File | null; photos: File[]; remove: string[] };

type Parsed =
  | { ok: true; data: UnitPhotosInput }
  | { ok: false; errors: Record<string, { code: PhotoErrorCode | "invalid" }> };

const filesOf = (form: FormData, name: string): File[] =>
  pickedFiles(form.getAll(name).filter((v): v is File => typeof v !== "string"));

/** The photo fields of a unit form post. */
export function parseUnitPhotos(form: FormData): Parsed {
  const covers = filesOf(form, PHOTO_FIELDS.cover);
  const photos = filesOf(form, PHOTO_FIELDS.photos);
  const remove = form.getAll(PHOTO_FIELDS.remove).filter((v): v is string => typeof v === "string");
  const errors: Record<string, { code: PhotoErrorCode | "invalid" }> = {};
  const coverError = photoProblem(covers, 1);
  if (coverError) errors[PHOTO_FIELDS.cover] = { code: coverError };
  const galleryError = photoProblem(photos);
  if (galleryError) errors[PHOTO_FIELDS.photos] = { code: galleryError };
  else if (!coverError && totalBytes([...covers, ...photos]) > PHOTOS_MAX_TOTAL_BYTES) {
    errors[PHOTO_FIELDS.photos] = { code: "photo_total" };
  }
  if (remove.some((id) => !isUuid(id))) errors[PHOTO_FIELDS.remove] = { code: "invalid" };
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { cover: covers[0] ?? null, photos, remove: [...new Set(remove)] } };
}

/**
 * Multipart body of `PUT /business/unit/updateImages/:id`, or null when nothing changes.
 * Without a cover (none saved, none picked) the first new photo becomes the cover, since the
 * cards and lists show the cover.
 */
export function unitPhotosBody(input: UnitPhotosInput, hasCover: boolean): FormData | null {
  let cover = input.cover;
  let photos = input.photos;
  if (!cover && !hasCover && photos.length > 0) {
    cover = photos[0] ?? null;
    photos = photos.slice(1);
  }
  if (!cover && photos.length === 0 && input.remove.length === 0) return null;
  const body = new FormData();
  if (cover) body.append("main-image", cover, cover.name);
  for (const photo of photos) body.append("newImages[]", photo, photo.name);
  for (const id of input.remove) body.append("deleted_images[]", id);
  return body;
}

/** Backend field names of the photos call -> form fields (`newImages.3` -> `images`). */
export const PHOTO_BACKEND_FIELDS: Record<string, string> = {
  "main-image": PHOTO_FIELDS.cover,
  newImages: PHOTO_FIELDS.photos,
  deleted_images: PHOTO_FIELDS.remove,
};
