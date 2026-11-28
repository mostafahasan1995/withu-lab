import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { I18nContext } from 'nestjs-i18n';
import { MAX_PAGE, MAX_PER_PAGE, PageRequest } from './paginate';

export const DEFAULT_PER_PAGE = 8;

/** Reads `page` and `per_page` from the query; the argument is the route's default `per_page`. */
export const Page = createParamDecorator(
  (defaultPerPage: number | undefined, context: ExecutionContext) => {
    const request = context.switchToHttp().getRequest<Request>();
    return toPageRequest(
      request.query,
      `${request.protocol}://${request.get('host')}${request.originalUrl.split('?')[0]}`,
      I18nContext.current(context)?.lang ?? 'ar',
      defaultPerPage ?? DEFAULT_PER_PAGE,
    );
  },
);

export function toPageRequest(
  query: Record<string, unknown>,
  path: string,
  lang: string,
  defaultPerPage: number,
): PageRequest {
  const page = toInt(query.page);
  const perPage = toInt(query.per_page);
  return {
    page: page && page > 0 ? Math.min(page, MAX_PAGE) : 1,
    perPage: Math.min(perPage ?? defaultPerPage, MAX_PER_PAGE),
    path,
    lang,
  };
}

function toInt(value: unknown): number | undefined {
  const parsed = typeof value === 'string' ? Number.parseInt(value, 10) : NaN;
  return Number.isNaN(parsed) ? undefined : parsed;
}
