// Customers, the business's own (reception) bookings, the test user's booking requests and the
// unit reviews.
import { dataOf, intlPhone, loginOrdinary, rowsOf } from '../client.mjs';
import { day } from '../context.mjs';
import { BOOKINGS, CUSTOMERS, REQUESTS, REVIEWS, TEST_USER } from '../data.mjs';
import { loadUnits } from './catalog.mjs';

const customerBody = (c) => ({
  username: c.username,
  phone: c.phone,
  identity_residence: c.identity,
  identity_type: c.identity_type,
  nationality: c.nationality,
  country: c.country,
  city: c.city,
  type: c.tax ? 'company' : 'individual',
  ...(c.company && { company_name: c.company }),
  ...(c.tax && { tax_number: c.tax }),
  ...(c.birth && { date_of_birth: c.birth }),
  full_address: `${c.city} - حي ${c.neighborhood} - ${c.street}`,
  national_address_neighborhood: c.neighborhood,
  national_address_street: c.street,
  national_address_building_num: c.building,
  national_address_postal_code: c.postal,
  national_address_sub_number: '1234',
  national_address_country: c.country,
});

/** An active WithU account with this phone that is not one of ours (then the phone is skipped). */
async function phoneTaken(ctx, phone) {
  const rows = rowsOf(await ctx.get('business/CustomerList/search', { phone }));
  return rows.length > 0;
}

async function ourCustomers(ctx) {
  const rows = await ctx.list('business/CustomerList/FiltersAndSearch');
  return new Map(rows.map((row) => [String(row.phone), row]));
}

export async function customers(ctx) {
  const mine = await ourCustomers(ctx);
  for (const c of CUSTOMERS) {
    if (mine.has(c.phone)) {
      ctx.existing('customers', c.username, mine.get(c.phone).user_ordinary_id);
      continue;
    }
    try {
      if (await phoneTaken(ctx, c.phone)) {
        ctx.note(
          'customers',
          `${c.username}: phone ${c.phone} belongs to another account, not used`,
        );
        continue;
      }
      const row = dataOf(
        await ctx.post('business/CustomerList/add', customerBody(c)),
      );
      ctx.created('customers', c.username, {
        id: row?.user_ordinary_id ?? row?.id,
        key: c.key,
        phone: c.phone,
      });
    } catch (error) {
      ctx.failed('customers', c.username, error);
    }
  }
  await loadCustomers(ctx, true);
}

export async function loadCustomers(ctx, force = false) {
  if (ctx.refs.customers && !force) return;
  const mine = await ourCustomers(ctx);
  ctx.refs.customers = {};
  ctx.refs.customerRows = {};
  for (const c of CUSTOMERS) {
    const row = mine.get(c.phone);
    if (row) {
      ctx.refs.customers[c.key] = row.user_ordinary_id;
      ctx.refs.customerRows[c.key] = row;
    }
  }
}

function period(item) {
  if (item.hourly) {
    const date = day(item.hourly.day);
    return {
      status: 'hour',
      from: `${date} ${item.hourly.from}:00`,
      to: `${date} ${item.hourly.to}:00`,
    };
  }
  return { status: 'day', from: day(item.days[0]), to: day(item.days[1]) };
}

function paymentLines(ctx, booking, finalPrice) {
  return booking.pay.map((line) => {
    const amount =
      line.amount === 'full' ? finalPrice : Math.min(line.amount, finalPrice);
    const transfer = line.method === 'transfer';
    const id = ctx.refs.methods.get(transfer ? 'bank transfer' : 'cash');
    return {
      id,
      amount,
      ...(transfer && ctx.refs.bankId ? { bank_id: ctx.refs.bankId } : {}),
    };
  });
}

/** Rows of the business's bookings (all statuses). */
async function allBookings(ctx) {
  return ctx.list('business/reservation', {}, 500);
}

const unitIdsOf = (row) =>
  [
    ...(row.units ?? []).map((unit) => unit.id ?? unit.unit_id),
    ...(row.reserved_units ?? []).map((unit) => unit.unit_id ?? unit.id),
    row.unit_id,
  ].filter(Boolean);

export async function receptionBookings(ctx) {
  await loadUnits(ctx);
  await loadCustomers(ctx);
  const existing = await allBookings(ctx);
  for (const booking of BOOKINGS) {
    const unitId = ctx.refs.units[booking.unit];
    const tenantId = ctx.refs.customers[booking.customer];
    if (!unitId || !tenantId) {
      ctx.note(
        'bookings',
        `${booking.key}: unit or customer missing, not booked`,
      );
      continue;
    }
    const known = ctx.manifest.records.bookings?.[booking.key];
    const same = existing.find(
      (row) =>
        (known && row.id === known.id) ||
        ((row.user_ordinary_id ?? row.user_ordinary?.id) === tenantId &&
          unitIdsOf(row).includes(unitId)),
    );
    if (same) {
      ctx.existing('bookings', booking.key, same.id);
      continue;
    }
    try {
      const when = period(booking);
      const quote = dataOf(
        await ctx.post('business/reservation/CalculateTheReservationPrice', {
          reservation_source: 'reception',
          status: when.status,
          unit_ids: [unitId],
          from: when.from,
          to: when.to,
          tax_rate: true,
          escorts: booking.escorts,
          escorts_child: booking.children ?? 0,
        }),
      );
      const finalPrice = Number(quote?.final_price ?? 0);
      const row = dataOf(
        await ctx.post('business/reservation/add', {
          reservationPrice_id: quote.reservation_price_id,
          user_ordinary_id: tenantId,
          escorts: booking.escorts,
          escorts_child: booking.children ?? 0,
          note: booking.note,
          payment_method: paymentLines(ctx, booking, finalPrice),
        }),
      );
      ctx.created('bookings', booking.key, {
        id: row?.id,
        unit: booking.unit,
        customer: booking.customer,
        from: when.from,
        to: when.to,
        total: finalPrice,
      });
      if (booking.cancel) {
        await ctx.post(`business/reservation/cancellation/${row.id}/false`, {
          payment_methods: [],
          reason: booking.cancel,
        });
        ctx.manifest.records.bookings[booking.key].cancelled = true;
        ctx.note('bookings', `${booking.key}: cancelled`);
      }
    } catch (error) {
      ctx.failed('bookings', booking.key, error);
    }
  }
}

/** The test user: the given phone, or the first phone of the list that has no account yet. */
async function testUser(ctx) {
  if (ctx.testUser) return ctx.testUser;
  const remembered = ctx.manifest.test_user?.phone;
  let phone = ctx.env.testUserPhone
    ? intlPhone(ctx.env.testUserPhone)
    : remembered;
  if (!phone) {
    for (const candidate of TEST_USER.phones) {
      if (!(await phoneTaken(ctx, candidate))) {
        phone = candidate;
        break;
      }
    }
  }
  if (!phone)
    throw new Error(
      'every test user phone of the list is taken; set DEMO_TEST_USER_PHONE',
    );
  const login = await loginOrdinary(ctx.api, phone, ctx.env.otp);
  if (!login.user?.username) {
    await ctx.api.request('POST', 'ordinaries/updateProfileUserOrdinary', {
      body: TEST_USER.profile,
      token: login.token,
    });
  }
  ctx.manifest.test_user = {
    phone,
    local_phone: `0${phone.slice(3)}`,
    id: login.id,
  };
  ctx.testUser = login;
  return login;
}

export async function requests(ctx) {
  await loadUnits(ctx);
  let user;
  try {
    user = await testUser(ctx);
  } catch (error) {
    ctx.failed('requests', 'test user', error);
    return;
  }
  const existing = rowsOf(
    await ctx.api.get('ordinaries/reservation', { per_page: 100 }, user.token),
  );
  const pending = existing.filter((row) => row.status === 'pending');
  for (const request of REQUESTS) {
    const unitId = ctx.refs.units[request.unit];
    if (!unitId) {
      ctx.note('requests', `${request.key}: unit missing`);
      continue;
    }
    const known = ctx.manifest.records.requests?.[request.key];
    if (known && existing.some((row) => row.id === known.id)) {
      ctx.existing('requests', request.key, known.id);
      continue;
    }
    if (!known && pending.length >= REQUESTS.length) {
      ctx.existing('requests', request.key, null);
      continue;
    }
    try {
      const when = period(request);
      const quote = dataOf(
        await ctx.api.post(
          'ordinaries/reservation/CalculateTheReservationPrice',
          {
            reservation_source: 'with_u',
            status: when.status,
            unit_ids: [unitId],
            from: when.from,
            to: when.to,
            escorts: request.escorts,
            escorts_child: request.children ?? 0,
          },
          user.token,
        ),
      );
      const row = dataOf(
        await ctx.api.post(
          'ordinaries/reservation/add',
          {
            reservationPrice_id: quote.reservation_price_id,
            escorts: request.escorts,
            escorts_child: request.children ?? 0,
            received_amount_tenant: 0,
          },
          user.token,
        ),
      );
      if (row?.payment)
        throw new Error(
          'the request opened an online payment; stopping requests',
        );
      ctx.created('requests', request.key, {
        id: row?.id,
        unit: request.unit,
        from: when.from,
        to: when.to,
        status: row?.status,
      });
    } catch (error) {
      ctx.failed('requests', request.key, error);
      if (String(error.message).includes('online payment')) break;
    }
  }
}

/** Reviews by the test user and by customers whose WithU account this script made. */
export async function reviews(ctx) {
  await loadUnits(ctx);
  const madeCustomers = new Set(
    Object.values(ctx.manifest.records.customers ?? {}).map((row) => row.key),
  );
  const tokens = {};
  for (const review of REVIEWS) {
    const unitId = ctx.refs.units[review.unit];
    const key = `${review.by}-${review.unit}`;
    if (!unitId) continue;
    if (ctx.manifest.records.reviews?.[key]) {
      ctx.existing('reviews', key, ctx.manifest.records.reviews[key].id);
      continue;
    }
    try {
      if (!tokens[review.by]) {
        if (review.by === 'TEST') {
          tokens.TEST = (await testUser(ctx)).token;
        } else {
          if (!madeCustomers.has(review.by)) {
            ctx.note(
              'reviews',
              `${key}: customer account not made by this script, not used`,
            );
            continue;
          }
          const customer = CUSTOMERS.find((c) => c.key === review.by);
          const login = await loginOrdinary(
            ctx.api,
            customer.phone,
            ctx.env.otp,
          );
          if (!login.user?.username) {
            await ctx.api.request(
              'POST',
              'ordinaries/updateProfileUserOrdinary',
              {
                body: {
                  username: customer.username,
                  city: customer.city,
                  country: customer.country,
                },
                token: login.token,
              },
            );
          }
          tokens[review.by] = login.token;
        }
      }
      const [cleanliness, accuracy, checkIn, communication, value] =
        review.scores;
      const row = dataOf(
        await ctx.api.post(
          'ordinaries/review/add',
          {
            unit_id: unitId,
            cleanliness,
            accuracy,
            check_in: checkIn,
            communication,
            value,
            reason: review.reason,
          },
          tokens[review.by],
        ),
      );
      ctx.created('reviews', key, {
        id: row?.id,
        unit: review.unit,
        by: review.by,
      });
    } catch (error) {
      ctx.failed('reviews', key, error);
    }
  }
}
