import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FakeTranslationService } from './fake-translation.service';
import { GoogleTranslationService } from './google-translation.service';
import { LocalTranslationFiles } from './translation-files';
import { TranslationDispatcher } from './translation-dispatcher';
import { TranslationProcessor } from './translation-processor';
import { TranslationSources } from './translation-sources';
import { decodeIfBase64, translateAttributes } from './translate-attributes';
import { InMemoryJobQueue } from '../queue/in-memory-job-queue';
import type { PrismaService } from '../../prisma/prisma.service';

describe('GoogleTranslationService', () => {
  const reply = (body: unknown, ok = true, status = 200) =>
    jest
      .fn()
      .mockResolvedValue({ ok, status, json: () => Promise.resolve(body) });

  it('joins the translated sentences', async () => {
    const fetcher = reply([
      [
        ['Hello. ', 'مرحبا. '],
        ['World', 'عالم'],
      ],
      null,
      'ar',
    ]);

    const text = await new GoogleTranslationService(fetcher).translate(
      'مرحبا. عالم',
      'en',
    );

    expect(text).toBe('Hello. World');
    const [url, init] = fetcher.mock.calls[0] as [
      string,
      { body: URLSearchParams },
    ];
    expect(url).toContain('translate_a/single');
    expect(init.body.get('tl')).toBe('en');
    expect(init.body.get('q')).toBe('مرحبا. عالم');
  });

  it('does not call the network for blank text', async () => {
    const fetcher = reply([]);

    await expect(
      new GoogleTranslationService(fetcher).translate('  ', 'en'),
    ).resolves.toBe('  ');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('fails on an HTTP error or an unexpected answer', async () => {
    await expect(
      new GoogleTranslationService(reply({}, false, 429)).translate('a', 'en'),
    ).rejects.toThrow('HTTP 429');
    await expect(
      new GoogleTranslationService(reply({ x: 1 })).translate('a', 'en'),
    ).rejects.toThrow('Unexpected');
  });
});

describe('translateAttributes', () => {
  it('translates non-empty strings only', async () => {
    const service = new FakeTranslationService();

    const result = await translateAttributes(
      service,
      { name: 'Riyadh', description: '', note: null, count: 3 },
      'fr',
    );

    expect(result).toEqual({ name: '[fr] Riyadh' });
  });

  it('decodes base64 text before translating', async () => {
    const service = new FakeTranslationService();
    const encoded = Buffer.from('Hello there').toString('base64');

    expect(decodeIfBase64(encoded)).toBe('Hello there');
    expect(decodeIfBase64('Riyadh')).toBe('Riyadh');
    await translateAttributes(service, { body: encoded }, 'ar');
    expect(service.calls[0].text).toBe('Hello there');
  });
});

describe('LocalTranslationFiles', () => {
  let root: string;
  let files: LocalTranslationFiles;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'withu-trans-'));
    files = new LocalTranslationFiles(root);
  });

  afterEach(() => rm(root, { recursive: true, force: true }));

  it('creates a file, adds rows to it and reads them back', async () => {
    const path = await files.save(null, 'u1', 'en', { name: 'A' });
    await files.save(path, 'u2', 'en', { name: 'B' });
    await files.save(path, 'u1', 'en', { name: 'A2' });

    expect(path).toMatch(/^trans_[0-9a-f]+\.json$/);
    await expect(files.read(path, 'u1', 'en')).resolves.toEqual({ name: 'A2' });
    await expect(files.read(path, 'u2', 'en')).resolves.toEqual({ name: 'B' });
    await expect(files.read(path, 'u1', 'fr')).resolves.toBeNull();
    await expect(files.read('missing.json', 'u1', 'en')).resolves.toBeNull();
  });

  it('refuses paths outside the folder', async () => {
    await expect(files.read('../x.json', 'a', 'en')).rejects.toThrow(/outside/);
  });
});

describe('TranslationProcessor', () => {
  const prisma = {
    languagesTranslation: {
      findMany: jest.fn().mockResolvedValue([{ code: 'en' }, { code: 'fr' }]),
    },
    tempData: {
      deleteMany: jest.fn((args: unknown) => args),
      create: jest.fn((args: unknown) => args),
    },
    $transaction: jest.fn().mockResolvedValue([]),
  };
  const service = new FakeTranslationService();
  const sources = new TranslationSources();
  const files = { save: jest.fn(), read: jest.fn() };
  const saveFilePath = jest.fn();
  const processor = new TranslationProcessor(
    prisma as unknown as PrismaService,
    service,
    files,
    sources,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    service.calls.length = 0;
    sources.register({
      key: 'Cities',
      attributes: ['name'],
      loadAll: () => Promise.resolve([{ id: '1', name: 'Riyadh', sort: 1 }]),
      loadOne: (id) =>
        Promise.resolve({
          id,
          translateFilePath: null,
          values: { name: 'Riyadh' },
        }),
      saveFilePath,
    });
  });

  it('stores all rows translated per active language under <Key>.<lang>', async () => {
    await processor.translateConstants('Cities');

    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(prisma.tempData.deleteMany).toHaveBeenCalledWith({
      where: { key: 'Cities.fr' },
    });
    expect(prisma.tempData.create).toHaveBeenCalledWith({
      data: {
        key: 'Cities.fr',
        data: [{ id: '1', name: '[fr] Riyadh', sort: 1 }],
      },
    });
  });

  it('translates one row into the JSON file and saves its path', async () => {
    files.save
      .mockResolvedValueOnce('trans_a.json')
      .mockResolvedValueOnce('trans_a.json');

    await processor.translateContent('Cities', 'c1');

    expect(files.save).toHaveBeenNthCalledWith(1, null, 'c1', 'en', {
      name: '[en] Riyadh',
    });
    expect(files.save).toHaveBeenNthCalledWith(2, 'trans_a.json', 'c1', 'fr', {
      name: '[fr] Riyadh',
    });
    expect(saveFilePath).toHaveBeenCalledWith('c1', 'trans_a.json');
  });

  it('keeps the texts the source knows instead of translating them', async () => {
    sources.register({
      key: 'Known',
      attributes: ['name', 'note'],
      loadAll: () =>
        Promise.resolve([
          { id: '1', name: 'جدة', note: 'x', name_en: 'Jeddah' },
        ]),
      loadOne: (id) =>
        Promise.resolve({
          id,
          translateFilePath: 'trans_k.json',
          values: { name: 'جدة', note: 'x' },
        }),
      knownTexts: (row, lang): Record<string, string> =>
        lang === 'en' && row.name === 'جدة' ? { name: 'Jeddah' } : {},
    });
    files.save.mockResolvedValue('trans_k.json');

    await processor.translateConstants('Known');
    await processor.translateContent('Known', 'k1');

    expect(prisma.tempData.create).toHaveBeenCalledWith({
      data: {
        key: 'Known.en',
        data: [{ id: '1', name: 'Jeddah', note: '[en] x', name_en: 'Jeddah' }],
      },
    });
    expect(prisma.tempData.create).toHaveBeenCalledWith({
      data: {
        key: 'Known.fr',
        data: [
          { id: '1', name: '[fr] جدة', note: '[fr] x', name_en: 'Jeddah' },
        ],
      },
    });
    expect(files.save).toHaveBeenCalledWith('trans_k.json', 'k1', 'en', {
      note: '[en] x',
      name: 'Jeddah',
    });
    expect(service.calls).not.toContainEqual({ text: 'جدة', target: 'en' });
  });

  it('rejects an unknown source or job', async () => {
    await expect(processor.translateConstants('Nope')).rejects.toThrow(
      /No translation source/,
    );
    await expect(processor.run('other', { key: 'Cities' })).rejects.toThrow(
      /Unknown/,
    );
  });

  it('runs the jobs that the dispatcher queued', async () => {
    const queue = new InMemoryJobQueue();
    queue.process('translation', (job, name) =>
      processor.run(name, job as never),
    );

    await new TranslationDispatcher(queue).constants('Cities');
    expect(queue.jobs).toEqual([
      { queue: 'translation', name: 'constants', data: { key: 'Cities' } },
    ]);
    await queue.drain();

    expect(prisma.tempData.create).toHaveBeenCalledTimes(2);
  });
});
