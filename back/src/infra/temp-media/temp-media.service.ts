import { Inject, Injectable } from '@nestjs/common';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import type { ValidationIssue } from '../../common/validation/validation-failed.exception';
import { notOwned } from '../../hr/hr-support';
import { PrismaService } from '../../prisma/prisma.service';
import { assertPhoto } from '../http/upload-rules';
import { problem } from '../http/problems';
import {
  FILE_STORAGE,
  type StorageAdapter,
  type UploadedFile,
} from '../storage/storage.types';

export const TEMP_MEDIA_FOLDER = 'images/PropertySection/TempMedia';

/** A stored file name (see `storedFileName`): no slash, so no other folder and no `..` segment. */
const FILE_NAME = /^[\p{L}\p{N}._-]+$/u;

/** True for a path `save` can have returned: one file name right inside the temp folder. */
export function isTempMediaPath(path: string): boolean {
  const prefix = `${TEMP_MEDIA_FOLDER}/`;
  if (!path.startsWith(prefix)) {
    return false;
  }
  const name = path.slice(prefix.length);
  return FILE_NAME.test(name) && name !== '.' && name !== '..';
}

@Injectable()
export class TempMediaService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: StorageAdapter,
  ) {}

  /**
   * Stores the photo (or else the video) and remembers it, with the business user who sent it,
   * until a form uses it. Returns the path.
   */
  async save(
    userId: string,
    image?: UploadedFile,
    video?: UploadedFile,
  ): Promise<string> {
    const file = image ?? video;
    if (image) {
      assertPhoto(image, 'image');
    }
    if (!file) {
      throw problem();
    }
    const url = await this.storage.save(file, TEMP_MEDIA_FOLDER);
    await this.prisma.tempMedia.create({ data: { url, userId } });
    return url;
  }

  /**
   * Deletes the files and their `temp_media` rows. Every path must be a temp file this user
   * uploaded (`UserOwnsModel`): another user's upload, a unit photo, `..` or any other path fails
   * like an unknown one, and then nothing is deleted.
   */
  async remove(paths: string[], userId: string): Promise<void> {
    const issues: ValidationIssue[] = [];
    for (const [index, path] of paths.entries()) {
      if (!(await this.isOwn(path, userId))) {
        issues.push(...notOwned(`deleted_images.${index}`).issues);
      }
    }
    if (issues.length) {
      throw new ValidationFailedException(issues);
    }
    for (const path of new Set(paths)) {
      await this.storage.delete(path);
      await this.prisma.tempMedia.deleteMany({ where: { url: path, userId } });
    }
  }

  private async isOwn(path: string, userId: string): Promise<boolean> {
    if (!isTempMediaPath(path)) {
      return false;
    }
    return (
      (await this.prisma.tempMedia.count({ where: { url: path, userId } })) > 0
    );
  }
}
