/** Guest counts of the search bar (adults, children, infants, pets) and their limits. */

export const guestKinds = ["adults", "children", "infants", "pets"] as const;
export type GuestKind = (typeof guestKinds)[number];
export type Guests = Record<GuestKind, number>;

export const defaultGuests: Guests = { adults: 1, children: 0, infants: 0, pets: 0 };

/** Inclusive limits per kind. At least one adult books the stay. */
export const guestLimits: Record<GuestKind, { min: number; max: number }> = {
  adults: { min: 1, max: 16 },
  children: { min: 0, max: 10 },
  infants: { min: 0, max: 5 },
  pets: { min: 0, max: 5 },
};

export function canChange(guests: Guests, kind: GuestKind, delta: number): boolean {
  const next = guests[kind] + delta;
  return next >= guestLimits[kind].min && next <= guestLimits[kind].max;
}

/** Returns new counts with `kind` moved by `delta`, clamped to its limits. */
export function changeGuests(guests: Guests, kind: GuestKind, delta: number): Guests {
  const { min, max } = guestLimits[kind];
  return { ...guests, [kind]: Math.min(max, Math.max(min, guests[kind] + delta)) };
}

/** People who take a bed (adults + children); the backend's `num_person_guest`. */
export function bookingGuests(guests: Guests): number {
  return guests.adults + guests.children;
}

/** Reads counts from URL params, falling back to the defaults for missing or invalid values. */
export function parseGuests(read: (key: GuestKind) => string | null | undefined): Guests {
  const result = { ...defaultGuests };
  for (const kind of guestKinds) {
    const raw = read(kind);
    if (raw == null || !/^\d+$/.test(raw)) continue;
    const { min, max } = guestLimits[kind];
    result[kind] = Math.min(max, Math.max(min, Number(raw)));
  }
  return result;
}
