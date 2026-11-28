import { Inject, Injectable } from '@nestjs/common';
import { assertImage, assertMimesMax } from '../../infra/http/upload-rules';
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

/** Stores and deletes the images and videos of units and lookups on `FILE_STORAGE`. */
@Injectable()
export class MediaService {
  constructor(@Inject(FILE_STORAGE) private readonly storage: StorageAdapter) {}

  /** Lookup image rule: `image|mimes:jpeg,png,jpg,gif|max:2048`. */
  assertLookupImage(file: UploadedFile): void {
    assertImage(file, 'image');
    assertMimesMax(file, 'image', LOOKUP_EXTENSIONS, LOOKUP_MAX_KB);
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
