import { NestExpressApplication } from '@nestjs/platform-express';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTestApp } from '../create-test-app';

jest.setTimeout(60_000);

/** Routes of docs/api/warehouse-hr.md that are deliberately not ported (see the module report). */
const NOT_PORTED = [
  // The controller methods never existed: the old routes always answered 500.
  'GET /api/v1/business/ERP/Inventory/productBrand/:id',
  'GET /api/v1/business/ERP/Inventory/productUnit/:id',
  'GET /api/v1/business/ERP/Inventory/supplier/:id',
  // Shadowed by `GET product/{id}` in the old router, so it never ran.
  'GET /api/v1/business/ERP/Inventory/product/details',
];

interface Layer {
  route?: { path: string; methods: Record<string, boolean> };
}

function documentedRoutes(): string[] {
  const doc = readFileSync(
    join(__dirname, '../../docs/api/warehouse-hr.md'),
    'utf8',
  );
  return [...doc.matchAll(/^\| (GET|POST|PUT|DELETE) \| `([^`]+)`/gm)].map(
    ([, method, path]) => `${method} ${path.replace(/\{(\w+)\}/g, ':$1')}`,
  );
}

describe('Route inventory of warehouse-hr (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(() => app.close());

  it('serves every documented route except the ones listed as not ported', () => {
    const router = app.getHttpAdapter().getInstance() as {
      router: { stack: Layer[] };
    };
    const registered = new Set(
      router.router.stack.flatMap(({ route }) =>
        route
          ? Object.keys(route.methods).map(
              (method) => `${method.toUpperCase()} ${route.path}`,
            )
          : [],
      ),
    );

    const documented = documentedRoutes();
    expect(documented).toHaveLength(74);
    const missing = documented.filter(
      (route) => !registered.has(route) && !NOT_PORTED.includes(route),
    );
    expect(missing).toEqual([]);
    for (const route of NOT_PORTED) {
      expect(registered.has(route)).toBe(false);
    }
  });
});
