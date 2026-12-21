import { normalizePhone } from '../../common/phone/normalize-phone';
import { toApiRow } from '../../common/serialization/to-api-row';
import type { ContactMessage, Prisma } from '../../generated/prisma/client';
import type { SendContactMessageDto } from './contact-message.dto';

/** `status` of the admin list: unread (never opened) or read. */
export const CONTACT_STATUSES = ['read', 'unread'] as const;

export interface ContactMessageFilters {
  /** Part of the name, e-mail or phone. */
  search?: string;
  status?: string;
}

const NO_MATCH: Prisma.ContactMessageWhereInput = { id: { in: [] } };
const MAX_SEARCH = 100;

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== ''
    ? value.trim().slice(0, MAX_SEARCH)
    : undefined;

/** What the admin list reads from the query string (`search`, `status`). */
export const contactMessageFilters = (
  query: Record<string, unknown>,
): ContactMessageFilters => ({
  search: text(query.search),
  status: text(query.status),
});

/**
 * The digits to look for in the stored phones (`9665` + 8 digits): a search typed as a phone
 * (`055 123`, `+966 55`) without its `0` / `966` prefix, so `0551` finds `966551...`.
 */
export function phoneNeedle(search: string): string | null {
  const digits = search.replace(/[\s()+-]/g, '');
  if (!/^\d{3,}$/.test(digits)) {
    return null;
  }
  return digits.replace(/^(?:00966|966|0)/, '') || null;
}

/** Prisma `where` of the admin list; an unknown status gives no rows. */
export function contactMessageWhere(
  filters: ContactMessageFilters,
): Prisma.ContactMessageWhereInput {
  const { search, status } = filters;
  if (status && !(CONTACT_STATUSES as readonly string[]).includes(status)) {
    return NO_MATCH;
  }
  const where: Prisma.ContactMessageWhereInput = {};
  if (status) {
    where.readAt = status === 'read' ? { not: null } : null;
  }
  if (search) {
    const phone = phoneNeedle(search);
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
      { phone: { contains: phone ?? search } },
    ];
  }
  return where;
}

/** The columns of a new message: empty optional fields become null, the phone `9665...`. */
export function contactMessageColumns(dto: SendContactMessageDto) {
  return {
    name: dto.name,
    email: dto.email || null,
    phone: dto.phone ? normalizePhone(dto.phone) : null,
    message: dto.message,
  };
}

/** The API shape: the row in snake_case plus `is_read`. */
export const presentContactMessage = (row: ContactMessage) => ({
  ...toApiRow(row),
  is_read: row.readAt !== null,
});
