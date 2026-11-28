import {
  DeleteObjectCommand,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import { UploadedFile, UrlStorageAdapter } from './storage.types';
import { normalizeFolder, storedFileName } from './stored-file-name';

/** The only part of `S3Client` used here, so tests can pass a fake. */
export type S3Sender = Pick<S3Client, 'send'>;

/** S3-compatible storage (DigitalOcean Spaces). Files are public-read, like the old `do_spaces` disk. */
export class S3FileStorage implements UrlStorageAdapter {
  constructor(
    private readonly client: S3Sender,
    private readonly bucket: string,
    private readonly publicUrl: string,
  ) {}

  async save(file: UploadedFile, folder: string): Promise<string> {
    const path = `${normalizeFolder(folder)}/${storedFileName(file.originalname)}`;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: path,
        Body: file.buffer,
        ContentType: file.mimetype,
        ACL: 'public-read',
      }),
    );
    return path;
  }

  async delete(path: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: path }),
    );
  }

  url(path: string): string {
    return `${this.publicUrl.replace(/\/+$/, '')}/${path}`;
  }
}
