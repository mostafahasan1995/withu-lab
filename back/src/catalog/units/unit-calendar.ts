/** Hours of a day that are blocked or booked, as the old `calender` of a unit. */
export interface CalendarHour {
  hour: string;
  reservation_ids: string[];
}

export interface CalendarDay {
  day: string;
  hours: (string | CalendarHour)[];
  is_blocked: boolean;
  reservation_ids: string[];
}

export interface BlockedInput {
  day: string;
  /** Blocked hours; only used when the unit is rented by the hour. */
  hours: string[] | null;
}

export interface ReservedInput {
  reservationId: string;
  /** `[{day, hours}]` of the booking. */
  dayHour: { day: string; hours: string[] }[];
}

const asHour = (item: string | CalendarHour): CalendarHour =>
  typeof item === 'string' ? { hour: item, reservation_ids: [] } : item;

/**
 * Port of `ReservedUnitsRepo::getOverlappingDaysWithHours`: blocked days first, then each
 * reservation merged per day (a full-day booking has no hours).
 */
export function buildCalendar(
  blocked: BlockedInput[],
  reserved: ReservedInput[],
  hourly: boolean,
): {
  day: string;
  hours: CalendarHour[];
  is_blocked: boolean;
  reservation_ids: string[];
}[] {
  const days = new Map<string, CalendarDay>();
  for (const { day, hours } of [...blocked].sort((a, b) =>
    a.day.localeCompare(b.day),
  )) {
    const entry = days.get(day) ?? {
      day,
      hours: [],
      is_blocked: true,
      reservation_ids: [],
    };
    if (hourly) {
      entry.hours.push(...(hours ?? []));
    }
    days.set(day, entry);
  }

  for (const { reservationId, dayHour } of reserved) {
    for (const { day, hours } of dayHour) {
      const entry = days.get(day) ?? {
        day,
        hours: [],
        is_blocked: false,
        reservation_ids: [],
      };
      days.set(day, entry);
      if (entry.is_blocked) {
        for (const hour of hours) {
          entry.hours.push({ hour, reservation_ids: [reservationId] });
        }
      } else if (hours.length === 0) {
        entry.reservation_ids.push(reservationId);
      } else {
        for (const hour of hours) {
          const found = entry.hours
            .map(asHour)
            .find((item) => item.hour === hour);
          if (found) {
            found.reservation_ids.push(reservationId);
          } else {
            entry.hours.push({ hour, reservation_ids: [reservationId] });
          }
        }
      }
    }
  }

  return [...days.values()].map((entry) => {
    const hours = entry.hours.map(asHour);
    return entry.is_blocked
      ? { day: entry.day, hours, is_blocked: true, reservation_ids: [] }
      : {
          day: entry.day,
          hours,
          is_blocked: false,
          reservation_ids: hours.length
            ? [...new Set(hours.flatMap((item) => item.reservation_ids))]
            : entry.reservation_ids,
        };
  });
}
