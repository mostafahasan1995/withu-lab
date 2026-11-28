# withunew-front

واجهات With U الجديدة: موقع عام مع حسابات المستخدمين (`apps/web`) ولوحة إدارة (`apps/admin`).
كل تطبيق يُبنى وينشر وحده على دومينه، بجلسة وكوكيز منفصلة. الباك: `withu-new/withunew-back`.

The new With U frontends: the public site with user accounts (`apps/web`) and the admin
dashboard (`apps/admin`). Each app builds and deploys on its own domain with its own session.

## البنية / Structure

```
apps/
  web/            الموقع العام + حساب المستخدم (business, ordinary)       :3000
  admin/          لوحة الإدارة (admin, employee)                          :3001
packages/
  ui/             مكونات بنمط shadcn/ui، ألوان دلالية فقط / shadcn-style components, semantic tokens only
  theme/          tokens.css + theme.config.ts + Tailwind preset + fonts — المكان الوحيد للهوية
  api-client/     عميل مولّد من Swagger الباك (openapi-typescript + openapi-fetch)
  auth/           الجلسة المشفرة والكوكيز (server-only, iron-session)
  i18n/           اللغات (ar افتراضية RTL، en) والرسائل المشتركة
  config/         ESLint, TypeScript, Prettier, أمن الهيدرز, فحص الألوان والاتجاهات
```

- التطبيقان لا يستوردان من بعض، فقط من `packages/` (قاعدة ESLint `no-restricted-imports`).
  The two apps never import each other, only `packages/`.
- المتصفح لا يكلم الباك مباشرة؛ Next.js يعمل كـ BFF ويحمل التوكن في كوكي httpOnly.
  The browser never calls the backend; the token stays in an httpOnly cookie on the Next.js server.
- كل الصفحات تحت `/ar` أو `/en`؛ `/` يحوّل إلى `/ar`. كل تطبيق له `/healthz`.

## الأوامر / Commands

Node 22 (`.nvmrc`) و pnpm 10 (`corepack enable`).

```sh
pnpm install
cp apps/web/.env.example apps/web/.env.local       # ثم عدّل القيم / then edit
cp apps/admin/.env.example apps/admin/.env.local

pnpm dev            # التطبيقان / both apps (web :3000, admin :3001)
pnpm dev:web        # أو واحد / or one
pnpm dev:admin

pnpm typecheck
pnpm lint           # ESLint + withu-lint-styles (ألوان ثابتة واتجاهات فيزيائية)
pnpm test
pnpm build

pnpm api:gen        # توليد أنواع الـ API من packages/api-client/openapi.json
                    # أو من رابط: OPENAPI_SOURCE=https://<dev-backend>/docs-json pnpm api:gen
```

Docker (من جذر الريبو / from the repo root):

```sh
docker build -f apps/web/Dockerfile -t withu-web .
docker build -f apps/admin/Dockerfile -t withu-admin .
docker run -p 3000:3000 --env-file apps/web/.env.local withu-web
```

المتغيرات تُفحص بـ zod عند الإقلاع والتطبيق لا يقلع إذا ناقص متغير (`src/env.ts`).
لا شيء سري ببادئة `NEXT_PUBLIC_`.
Env vars are validated with zod at startup; the app refuses to start if one is missing.

## الثيم وتبديل الهوية / Theme and swapping the identity

الهوية: بنفسجي `#5A409B` (أساسي) وبرتقالي `#F8A15B` (`highlight`)، كحلي `#20172E` للنصوص والفوتر، خط Tajawal.
اللوغو حاليًا نص + حرف U مرسوم (`src/logo.tsx`) إلى أن يصل ملف SVG من المصمم.
Identity: purple `#5A409B` (primary) and orange `#F8A15B` (`highlight`), navy `#20172E` for text and
the footer, Tajawal font. The logo is a text wordmark + drawn "U" until the designer's SVG arrives.

الطبقات / Layers (`packages/theme/tokens.css`):

1. **primitives**: `--brand-50…900`, `--neutral-0…950`, … (ما يسلّمه المصمم / what the designer delivers)
2. **semantic**: `--background`, `--foreground`, `--primary`, `--secondary`, `--muted`, `--accent`,
   `--destructive`, `--success`, `--warning`, `--border`, `--input`, `--ring` — بنسخة ليلية تحت `.dark`
3. **other**: الخطوط، نصف قطر الزوايا، الظلال، مدد الحركة / fonts, radius, shadows, motion

Tailwind يقرأ الطبقة الدلالية فقط (`bg-primary`, `text-muted-foreground`, `border-border` …).
ألوان Tailwind الافتراضية محذوفة (`bg-blue-600` غير موجود أصلًا)، و`pnpm lint` يرفض:

- أي لون hex أو `rgb()`/`oklch()` داخل `apps/` و `packages/ui`
- ألوان Tailwind الخام (`text-gray-500`, `bg-white` …)
- الاتجاهات الفيزيائية `ml- mr- pl- pr- left- right- text-left border-l rounded-r …`؛
  استخدم المنطقية `ms- me- ps- pe- start- end- text-start border-s rounded-e …` ليعمل RTL و LTR تلقائيًا.

**يوم وصول الهوية / When the final identity arrives** — MR واحد يعدّل فقط:

1. `packages/theme/tokens.css`: قيم الـ primitives (والربط الدلالي إن لزم) للوضعين.
2. `packages/theme/src/theme.config.ts`: الاسم، الـ favicon، `theme-color`.
3. `packages/theme/src/logo.tsx`: اللوغو.
4. `packages/theme/src/fonts.ts`: الخطوط (next/font، مستضافة ذاتيًا).

لا تُلمس أي صفحة أو مكوّن. / No page or component changes.

## الأمان / Security

- CSP بـ nonce لكل طلب (`src/proxy.ts`)، بدون `unsafe-inline`، و `connect-src 'self'`.
- HSTS, nosniff, Referrer-Policy, Permissions-Policy (`packages/config/next/security.mjs`).
- الإدارة: `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Robots-Tag: noindex`, `Cache-Control: private, no-store`.
- كوكي الجلسة: `__Host-`, HttpOnly, Secure, Path=/, SameSite=Lax (web) / Strict (admin)، مفتاح مختلف لكل تطبيق.
