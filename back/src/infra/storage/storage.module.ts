import { S3Client } from '@aws-sdk/client-s3';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EnvironmentVariables,
  StorageDriver,
} from '../../config/env.validation';
import { LocalFileStorage } from './local-file-storage';
import { S3FileStorage } from './s3-file-storage';
import { FILE_STORAGE, UrlStorageAdapter } from './storage.types';

export function createFileStorage(
  config: ConfigService<EnvironmentVariables, true>,
): UrlStorageAdapter {
  const get = <K extends keyof EnvironmentVariables>(key: K) =>
    config.get(key, { infer: true });
  const publicUrl = get('STORAGE_PUBLIC_URL') ?? '';

  if (get('STORAGE_DRIVER') === StorageDriver.Local) {
    return new LocalFileStorage(get('STORAGE_LOCAL_DIR'), publicUrl);
  }
  const client = new S3Client({
    endpoint: get('STORAGE_ENDPOINT'),
    region: get('STORAGE_REGION'),
    credentials: {
      accessKeyId: get('STORAGE_KEY') as string,
      secretAccessKey: get('STORAGE_SECRET') as string,
    },
  });
  return new S3FileStorage(
    client,
    get('STORAGE_BUCKET') as string,
    publicUrl || (get('STORAGE_ENDPOINT') as string),
  );
}

/** Provides `FILE_STORAGE`, picked by `STORAGE_DRIVER=local|s3`. */
@Global()
@Module({
  providers: [
    {
      provide: FILE_STORAGE,
      inject: [ConfigService],
      useFactory: createFileStorage,
    },
  ],
  exports: [FILE_STORAGE],
})
export class StorageModule {}
