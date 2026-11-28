import { Inject, Injectable } from '@nestjs/common';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import {
  assertImage,
  assertMimesMax,
  assertPhoto,
} from '../../infra/http/upload-rules';
import {
  FILE_STORAGE,
  type StorageAdapter,
  type UploadedFile,
} from '../../infra/storage/storage.types';

/** Stored folders keep the old layout: `images/PropertySection/<Entity>`. */
export const MEDIA_FOLDERS = {
  category: 'images/PropertySection/UnitCategory',
  type: 'images/PropertySection/UnitType',
  mainInfo: 'images/PropertySection/UnitMainInfo',
  mainDescription: 'images/PropertySection/UnitMainDescription',
  feature: 'images/PropertySection/UnitFeature',
  unit: 'images/PropertySection/Unit',
  unitVideos: 'images/PropertySection/Unit/videos',
} as const;

const LOOKUP_EXTENSIONS = ['jpeg', 'png', 'jpg', 'gif'];
const LOOKUP_MAX_KB = 2048;

/** Gallery photos in one request (the cover and the video come on top). */
export const UNIT_IMAGES_PER_REQUEST = 10;

/** Stores and deletes the images and videos of units and lookups on `FILE_STORAGE`. */
@Injectable()
export class MediaService {
  constructor(@Inject(FILE_STORAGE) private readonly storage: StorageAdapter) {}

  /** Lookup image rule: `image|mimes:jpeg,png,jpg,gif|max:2048`. */
  assertLookupImage(file: UploadedFile): void {
    assertImage(file, 'image');
    assertMimesMax(file, 'image', LOOKUP_EXTENSIONS, LOOKUP_MAX_KB);
  }

  /** Cover or gallery photo of a unit: JPEG, PNG or WebP up to 5 MB. */
  assertUnitImage(file: UploadedFile, field: string): void {
    assertPhoto(file, field);
  }

  /** Gallery photos of one request: `<field>` `max:10`, then each one as `<field>.<i>`. */
  assertUnitImages(files: UploadedFile[], field: string): void {
    if (files.length > UNIT_IMAGES_PER_REQUEST) {
      throw new ValidationFailedException([
        {
          path: field,
          rule: 'max_array',
          args: { max: UNIT_IMAGES_PER_REQUEST },
          fallback: `The ${field} may not have more than ${UNIT_IMAGES_PER_REQUEST} items.`,
        },
      ]);
    }
    files.forEach((file, i) => this.assertUnitImage(file, `${field}.${i}`));
  }

  save(file: UploadedFile, folder: string): Promise<string> {
    return this.storage.save(file, folder);
  }

  /** The old `deleteFile`: a null path is ignored. */
  async delete(path: string | null | undefined): Promise<void> {
    if (path) {
      await this.storage.delete(path);
    }
  }
}
