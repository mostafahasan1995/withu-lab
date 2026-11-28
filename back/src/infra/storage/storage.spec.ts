import { DeleteObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalFileStorage } from './local-file-storage';
import { S3FileStorage } from './s3-file-storage';
import { normalizeFolder, storedFileName } from './stored-file-name';

const file = {
  originalname: 'My photo.PNG',
  mimetype: 'image/png',
  buffer: Buffer.from('data'),
};

describe('storedFileName', () => {
  it('keeps the extension and adds a timestamp and a random part', () => {
    const name = storedFileName(
      'My photo.PNG',
      new Date('2026-01-02T03:04:05Z'),
    );

    expect(name).toMatch(/^My_photo_20260102030405_[0-9a-f]{6}\.png$/);
  });

  it('drops directories from the client file name', () => {
    expect(storedFileName('../../etc/passwd')).toMatch(/^passwd_/);
    expect(storedFileName('..\\x\\a.jpg')).toMatch(/^a_.*\.jpg$/);
  });

  it('keeps Arabic letters', () => {
    expect(storedFileName('صورة.jpg')).toMatch(/^صورة_/);
  });
});

describe('normalizeFolder', () => {
  it('removes extra slashes', () => {
    expect(normalizeFolder('/images//Temp/')).toBe('images/Temp');
  });
});

describe('S3FileStorage', () => {
  const send = jest.fn().mockResolvedValue({});
  const storage = new S3FileStorage({ send }, 'bucket', 'https://cdn.test/');

  beforeEach(() => send.mockClear());

  it('uploads a public-read object and returns its path', async () => {
    const path = await storage.save(file, 'images/Temp');

    expect(path).toMatch(/^images\/Temp\/My_photo_\d{14}_[0-9a-f]{6}\.png$/);
    const command = send.mock.calls[0][0] as PutObjectCommand;
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toMatchObject({
      Bucket: 'bucket',
      Key: path,
      ContentType: 'image/png',
      ACL: 'public-read',
    });
  });

  it('deletes by key', async () => {
    await storage.delete('images/a.png');

    const command = send.mock.calls[0][0] as DeleteObjectCommand;
    expect(command).toBeInstanceOf(DeleteObjectCommand);
    expect(command.input).toEqual({ Bucket: 'bucket', Key: 'images/a.png' });
  });

  it('builds the public URL', () => {
    expect(storage.url('images/a.png')).toBe('https://cdn.test/images/a.png');
  });
});

describe('LocalFileStorage', () => {
  let root: string;
  let storage: LocalFileStorage;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'withu-storage-'));
    storage = new LocalFileStorage(root, 'http://localhost/uploads');
  });

  afterEach(() => rm(root, { recursive: true, force: true }));

  it('writes the file and deletes it', async () => {
    const path = await storage.save(file, 'images/Temp');

    expect((await readFile(storage.absolute(path))).toString()).toBe('data');
    await storage.delete(path);
    await expect(stat(storage.absolute(path))).rejects.toThrow();
  });

  it('ignores a missing file on delete', async () => {
    await expect(storage.delete('images/none.png')).resolves.toBeUndefined();
  });

  it('refuses paths outside the storage folder', async () => {
    await expect(storage.delete('../outside.txt')).rejects.toThrow(/outside/);
  });

  it('builds the public URL', () => {
    expect(storage.url('a/b.png')).toBe('http://localhost/uploads/a/b.png');
  });
});
