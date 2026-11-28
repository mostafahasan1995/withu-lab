import {
  DEFAULT_UPLOADS_PATH,
  serveLocalUploads,
  setUploadHeaders,
  uploadsPathOf,
} from './serve-uploads';

describe('uploadsPathOf', () => {
  it('uses the path of STORAGE_PUBLIC_URL', () => {
    expect(uploadsPathOf('http://back:3000/uploads')).toBe('/uploads');
    expect(uploadsPathOf('https://api.example.com/media/files/')).toBe(
      '/media/files',
    );
    expect(uploadsPathOf('/uploads/')).toBe('/uploads');
  });

  it('falls back to /uploads without a path', () => {
    expect(uploadsPathOf(undefined)).toBe(DEFAULT_UPLOADS_PATH);
    expect(uploadsPathOf('')).toBe('/uploads');
    expect(uploadsPathOf('http://localhost:3000')).toBe('/uploads');
    expect(uploadsPathOf('http://localhost:3000/')).toBe('/uploads');
    expect(uploadsPathOf('not a url')).toBe('/uploads');
  });
});

describe('serveLocalUploads', () => {
  it('serves the folder without index, redirects or dotfiles', () => {
    const useStaticAssets = jest.fn();
    const app = { useStaticAssets } as never;

    expect(
      serveLocalUploads(app, 'storage/uploads', 'http://back:3000/uploads'),
    ).toBe('/uploads');
    const [dir, options] = useStaticAssets.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(dir).toMatch(/\/storage\/uploads$/);
    expect(options).toMatchObject({
      prefix: '/uploads',
      index: false,
      redirect: false,
      dotfiles: 'ignore',
      fallthrough: true,
      maxAge: 86_400_000,
    });
  });

  it('sets nosniff and a sandbox CSP on every file', () => {
    const headers: Record<string, string> = {};
    setUploadHeaders({ setHeader: (name, value) => (headers[name] = value) });

    expect(headers).toEqual({
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });
  });
});
