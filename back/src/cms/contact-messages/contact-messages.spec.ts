import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { ContactMessage } from '../../generated/prisma/client';
import {
  contactMessageColumns,
  contactMessageFilters,
  contactMessageWhere,
  phoneNeedle,
  presentContactMessage,
} from './contact-message-content';
import { SendContactMessageDto } from './contact-message.dto';

const toDto = (body: object) => plainToInstance(SendContactMessageDto, body);
const failed = (body: object) =>
  validateSync(toDto(body))
    .map((error) => error.property)
    .sort();

describe('SendContactMessageDto', () => {
  const valid = { name: 'سارة', message: 'أحتاج مساعدة في الحجز' };

  it('needs a name and a message only', () => {
    expect(failed(valid)).toEqual([]);
    expect(failed({})).toEqual(['message', 'name']);
    expect(failed({ name: '   ', message: '  ' })).toEqual(['message', 'name']);
    expect(failed({ ...valid, email: '', phone: null })).toEqual([]);
  });

  it('checks the e-mail and the phone when they are given', () => {
    expect(failed({ ...valid, email: 'not-an-email', phone: '12345' })).toEqual(
      ['email', 'phone'],
    );
    for (const phone of [
      '0551234567',
      '551234567',
      '966551234567',
      '+966 55 123 4567',
      '055-123-4567',
    ]) {
      expect(failed({ ...valid, email: 'a@b.co', phone })).toEqual([]);
    }
    for (const phone of ['0451234567', '05512345678', '+1 202 555 0100', 'x']) {
      expect(failed({ ...valid, phone })).toEqual(['phone']);
    }
  });

  it('caps the lengths', () => {
    expect(
      failed({
        name: 'n'.repeat(256),
        email: `${'e'.repeat(250)}@x.com`,
        message: 'm'.repeat(5001),
      }),
    ).toEqual(['email', 'message', 'name']);
    expect(
      failed({ name: 'n'.repeat(255), message: 'm'.repeat(5000) }),
    ).toEqual([]);
  });
});

describe('contactMessageColumns', () => {
  it('trims, stores the phone as 9665... and empty fields as null', () => {
    expect(
      contactMessageColumns(
        toDto({
          name: ' Sara ',
          email: ' sara@example.com ',
          phone: '+966 55 123 4567',
          message: ' Hello ',
        }),
      ),
    ).toEqual({
      name: 'Sara',
      email: 'sara@example.com',
      phone: '966551234567',
      message: 'Hello',
    });
    expect(
      contactMessageColumns(
        toDto({ name: 'Sara', email: '', phone: '', message: 'Hi' }),
      ),
    ).toEqual({ name: 'Sara', email: null, phone: null, message: 'Hi' });
    expect(
      contactMessageColumns(
        toDto({ name: 'S', phone: '0551234567', message: 'm' }),
      ).phone,
    ).toBe('966551234567');
  });
});

describe('admin list filters', () => {
  it('reads search and status from the query', () => {
    expect(
      contactMessageFilters({ search: '  sara ', status: 'unread', page: '2' }),
    ).toEqual({ search: 'sara', status: 'unread' });
    expect(contactMessageFilters({ search: '', status: ['read'] })).toEqual({
      search: undefined,
      status: undefined,
    });
  });

  it('finds a phone typed with 0 or +966', () => {
    expect(phoneNeedle('055 123')).toBe('55123');
    expect(phoneNeedle('+966 55')).toBe('55');
    expect(phoneNeedle('551')).toBe('551');
    expect(phoneNeedle('sara')).toBeNull();
    expect(phoneNeedle('12')).toBeNull();
  });

  it('filters read / unread; an unknown status matches nothing', () => {
    expect(contactMessageWhere({})).toEqual({});
    expect(contactMessageWhere({ status: 'read' })).toEqual({
      readAt: { not: null },
    });
    expect(contactMessageWhere({ status: 'unread' })).toEqual({ readAt: null });
    expect(contactMessageWhere({ status: 'archived' })).toEqual({
      id: { in: [] },
    });
  });

  it('searches the name, e-mail and phone', () => {
    expect(contactMessageWhere({ search: '0551' })).toEqual({
      OR: [
        { name: { contains: '0551', mode: 'insensitive' } },
        { email: { contains: '0551', mode: 'insensitive' } },
        { phone: { contains: '551' } },
      ],
    });
    expect(contactMessageWhere({ search: 'Sara', status: 'unread' })).toEqual({
      readAt: null,
      OR: [
        { name: { contains: 'Sara', mode: 'insensitive' } },
        { email: { contains: 'Sara', mode: 'insensitive' } },
        { phone: { contains: 'Sara' } },
      ],
    });
  });
});

describe('presentContactMessage', () => {
  it('answers snake_case with is_read', () => {
    const at = new Date('2026-12-14T09:00:00.000Z');
    const row: ContactMessage = {
      id: 'm',
      name: 'Sara',
      email: null,
      phone: '966551234567',
      message: 'Hi',
      readAt: null,
      createdAt: at,
      updatedAt: at,
    };
    expect(presentContactMessage(row)).toEqual({
      id: 'm',
      name: 'Sara',
      email: null,
      phone: '966551234567',
      message: 'Hi',
      read_at: null,
      created_at: '2026-12-14T09:00:00.000000Z',
      updated_at: '2026-12-14T09:00:00.000000Z',
      is_read: false,
    });
    expect(presentContactMessage({ ...row, readAt: at }).is_read).toBe(true);
  });
});
