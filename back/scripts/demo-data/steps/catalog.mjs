// Properties and units through the add-property wizard, then the admin approval of those units.
import { dataOf } from '../client.mjs';
import { norm } from '../context.mjs';
import { PROPERTIES } from '../data.mjs';

const WEEKEND = ['thursday', 'friday', 'saturday'];

function byName(rows, wanted, field = 'name') {
  const list = (rows ?? []).filter((row) => row?.id);
  return (
    list.find((row) => norm(row[field] ?? row.title) === norm(wanted)) ??
    list[0] ??
    null
  );
}

function unitBody(unit, lookups) {
  const features = unit.features
    .map(
      (name) =>
        (lookups.features ?? []).find((row) => norm(row.name) === norm(name))
          ?.id,
    )
    .filter(Boolean);
  return {
    num_step: 1,
    is_complete_unit: 1,
    nameUnit: unit.title,
    descriptionUnit: unit.description,
    furnished: 1,
    num_unit: unit.num_unit,
    unit_category_id: byName(lookups.category, unit.category)?.id,
    num_person_guest: unit.guests,
    features: features.length ? features : undefined,
    exception: (lookups.exceptions ?? []).slice(0, 2).map((row) => row.id),
    reservation_type: unit.reservation_type,
    price: unit.price,
    type: 'day',
    hour_price: unit.hour_price,
    last_week_price: WEEKEND.map((dayName) => ({
      day: dayName,
      price: String(unit.weekend),
    })),
    type_hosting_id: (lookups.hosting_type ?? [])[0]?.id,
    entry_method_id: byName(
      lookups.entryMethods,
      unit.category === 'apartment' ? 'smart lock' : 'reception',
    )?.id,
    access_time: '16:00',
    leaving_time: '12:00',
    house_rules: 'يُمنع التدخين داخل الغرف، والهدوء بعد الساعة 12 ليلًا.',
  };
}

const compact = (body) =>
  Object.fromEntries(
    Object.entries(body).filter(([, value]) => value !== undefined),
  );

export async function properties(ctx) {
  const lookups = dataOf(await ctx.get('business/allFeatures')) ?? {};
  const existingProperties = await ctx.list('business/property');
  const existingUnits = await ctx.list('business/unit');
  ctx.refs.units = {};
  ctx.refs.unitData = {};

  for (const property of PROPERTIES) {
    let propertyId =
      existingProperties.find((row) => norm(row.name) === norm(property.name))
        ?.id ?? null;
    if (propertyId) ctx.existing('properties', property.name, propertyId);
    for (const unit of property.units) {
      ctx.refs.unitData[unit.key] = unit;
      const found = existingUnits.find(
        (row) => norm(row.title ?? row.name) === norm(unit.title),
      );
      if (found) {
        ctx.existing('units', unit.title, found.id);
        ctx.refs.units[unit.key] = found.id;
        continue;
      }
      try {
        const body = compact(unitBody(unit, lookups));
        if (propertyId) {
          body.property_id = propertyId;
        } else {
          Object.assign(body, {
            nameProperty: property.name,
            descriptionProperty: property.description,
            is_complete_property: 1,
            location: property.location,
          });
        }
        const answer = dataOf(await ctx.post('business/property/add', body));
        if (!propertyId) {
          propertyId = answer?.property?.id ?? null;
          ctx.created('properties', property.name, {
            id: propertyId,
            name: property.name,
          });
        }
        const unitId = answer?.unit_id ?? null;
        if (!unitId) throw new Error('the wizard answered without a unit id');
        ctx.refs.units[unit.key] = unitId;
        ctx.created('units', unit.title, {
          id: unitId,
          key: unit.key,
          property_id: propertyId,
          title: unit.title,
        });
      } catch (error) {
        ctx.failed('units', unit.title, error);
      }
    }
  }

  await approve(ctx);
}

/** The admin accepts the units this script made (only those) while they still wait. */
async function approve(ctx) {
  const mine = new Set(
    Object.values(ctx.manifest.records.units ?? {}).map((row) => row.id),
  );
  const rows = await ctx.list('business/unit');
  for (const [key, unitId] of Object.entries(ctx.refs.units)) {
    if (!mine.has(unitId)) continue;
    const row = rows.find((unit) => unit.id === unitId);
    if (row && row.status && row.status !== 'wait') continue;
    try {
      const { token } = await ctx.admin();
      await ctx.api.put(
        `admin/unit/acceptUnit/${unitId}`,
        { status: 'accepted', message: 'تمت مراجعة بيانات الوحدة وقبولها' },
        token,
      );
      ctx.created('unit_approvals', key, { id: unitId });
    } catch (error) {
      ctx.failed('unit_approvals', key, error);
    }
  }
}

/** Units of the account (made here or before) by key, for the later steps. */
export async function loadUnits(ctx) {
  if (ctx.refs.units && Object.keys(ctx.refs.units).length) return;
  ctx.refs.units = {};
  ctx.refs.unitData = {};
  const rows = await ctx.list('business/unit');
  for (const property of PROPERTIES) {
    for (const unit of property.units) {
      ctx.refs.unitData[unit.key] = unit;
      const found = rows.find(
        (row) => norm(row.title ?? row.name) === norm(unit.title),
      );
      if (found) ctx.refs.units[unit.key] = found.id;
    }
  }
}
