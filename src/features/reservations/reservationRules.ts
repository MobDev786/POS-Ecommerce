/**
 * The table-reservation rules, as the web storefront applies them: opening
 * hours into dates and slots, the schedule into tables and form fields, the
 * week's bookings into busy tables, and the details into a CreateReservations
 * body. Pure, so every rule is unit-tested; the screens and hooks only wire
 * these to the API and the hubs.
 */

/* --------------------------------- ids ---------------------------------- */

/** "1&&_<guid>" -> 1. Encrypted ids carry a new guid every time, so outlets are compared by this number. */
export const outletNumber = (value: unknown): number => {
  const number = Number(String(value ?? '').split('&&')[0]);
  return Number.isFinite(number) && number > 0 ? number : 0;
};

/**
 * The outlet id the reservation calls take: encrypted, unless it already is.
 * `encrypt` is the app's suffixId; it gives a new value on every call, so a
 * screen computes this once.
 */
export const reservationOutletId = (outletId: string | number, encrypt: (id: string) => string): string => {
  const value = String(outletId);
  return value.includes('&') ? value : encrypt(value);
};

/* ------------------------------ time and dates ----------------------------- */

const DAY_MINUTES = 24 * 60;

const pad = (value: number) => String(value).padStart(2, '0');

/** "18:30" -> 1110; null when it isn't a time. */
export const clockMinutes = (value: unknown): number | null => {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value ?? '').trim());
  if (!match) {
    return null;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59 || (hours === 24 && minutes > 0)) {
    return null;
  }
  return hours * 60 + minutes;
};

/** "6:30 PM" -> "18:30"; "12:05 AM" -> "00:05"; a 24-hour time comes back as it is. */
export const to24 = (time: string): string => {
  const match = /^\s*(\d{1,2}):(\d{2})\s*([AaPp][Mm])?\s*$/.exec(String(time ?? ''));
  if (!match) {
    return String(time ?? '');
  }
  let hours = Number(match[1]);
  const suffix = match[3]?.toUpperCase();
  if (suffix === 'AM') {
    hours = hours === 12 ? 0 : hours;
  } else if (suffix === 'PM') {
    hours = hours === 12 ? 12 : hours + 12;
  }
  return `${pad(hours)}:${match[2]}`;
};

/** "6:30 PM" -> "wh_1830", the slot id the web sends. */
export const slotIdFor = (time: string): string => `wh_${to24(time).replace(':', '')}`;

/** 1110 -> "6:30 PM". */
export const slotLabel = (minutes: number): string => {
  const hours = Math.floor(minutes / 60) % 24;
  return `${hours % 12 || 12}:${pad(minutes % 60)} ${hours < 12 ? 'AM' : 'PM'}`;
};

/** A Date as "YYYY-MM-DD" on the phone's calendar. */
export const isoDate = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const fromIso = (iso: string) => {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
};

export const addDays = (iso: string, days: number): string => {
  const date = fromIso(iso);
  date.setDate(date.getDate() + days);
  return isoDate(date);
};

/** 1 = Monday ... 7 = Sunday, the backend's day numbers. */
export const weekday = (iso: string): number => ((fromIso(iso).getDay() + 6) % 7) + 1;

/** Monday..Sunday of the week holding `iso`, the window GetReservations is asked for. */
export const weekRange = (iso: string): { startDate: string; endDate: string } => {
  const startDate = addDays(iso, 1 - weekday(iso));
  return { startDate, endDate: addDays(startDate, 6) };
};

/* ------------------------------ opening hours ------------------------------ */

export type TimingRange = { open: number; close: number; overnight: boolean };
export type DayTiming = { day: number; interval: number; ranges: TimingRange[] };

type Loose = Record<string, unknown>;
const pick = (source: unknown, ...keys: string[]): unknown => {
  if (!source || typeof source !== 'object') {
    return undefined;
  }
  for (const key of keys) {
    const value = (source as Loose)[key];
    if (value !== undefined && value !== null) {
      return value;
    }
  }
  return undefined;
};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/**
 * One outlet's timings from outletTimings, camelCase or PascalCase, with the
 * ranges the web ignores already dropped (no interval, or open = close).
 */
export function outletTimings(entries: unknown, outletId: unknown): DayTiming[] {
  const all = list(entries);
  const ours = outletNumber(outletId);
  const entry = ours
    ? all.find(item => outletNumber(pick(item, 'storeOutletID', 'StoreOutletID', 'outletId', 'OutletId')) === ours)
    : all[0];

  return list(pick(entry, 'timings', 'Timings')).flatMap(raw => {
    const day = Number(pick(raw, 'day', 'Day'));
    const interval = Number(pick(raw, 'intervalMinutes', 'IntervalMinutes'));
    if (!(day >= 1 && day <= 7) || !(interval > 0)) {
      return [];
    }
    const ranges = list(pick(raw, 'ranges', 'Ranges')).flatMap(range => {
      const open = clockMinutes(pick(range, 'open', 'Open'));
      const close = clockMinutes(pick(range, 'close', 'Close'));
      if (open === null || close === null || open === close) {
        return [];
      }
      return [{ open, close, overnight: close <= open }];
    });
    return ranges.length ? [{ day, interval, ranges }] : [];
  });
}

const timingsOn = (timings: readonly DayTiming[], day: number) => timings.filter(timing => timing.day === day);
const previousDay = (day: number) => (day === 1 ? 7 : day - 1);

/** Whether the outlet takes bookings on `iso`: its own hours, or last night's running past midnight. */
export function isDateOpen(timings: readonly DayTiming[], iso: string): boolean {
  const day = weekday(iso);
  if (timingsOn(timings, day).some(timing => timing.ranges.length)) {
    return true;
  }
  return timingsOn(timings, previousDay(day)).some(timing =>
    timing.ranges.some(range => range.overnight && range.close > 0),
  );
}

/**
 * The bookable times on `iso`, as "6:30 PM" labels in order: the day's own
 * ranges (an overnight one up to midnight) plus the after-midnight part of the
 * previous day's overnight ranges. On today, only times still ahead of `now`.
 */
export function slotsForDate(timings: readonly DayTiming[], iso: string, now: Date): string[] {
  const minutes = new Set<number>();
  const add = (from: number, to: number, step: number) => {
    for (let minute = from; minute < to; minute += step) {
      minutes.add(minute);
    }
  };

  const day = weekday(iso);
  for (const timing of timingsOn(timings, day)) {
    for (const range of timing.ranges) {
      add(range.open, range.overnight ? DAY_MINUTES : range.close, timing.interval);
    }
  }
  for (const timing of timingsOn(timings, previousDay(day))) {
    for (const range of timing.ranges) {
      if (range.overnight) {
        add(0, range.close, timing.interval);
      }
    }
  }

  const nowMinute = now.getHours() * 60 + now.getMinutes();
  const isToday = iso === isoDate(now);
  return [...minutes]
    .filter(minute => !isToday || minute > nowMinute)
    .sort((a, b) => a - b)
    .map(slotLabel);
}

export type SlotPeriod = 'lateNight' | 'morning' | 'afternoon' | 'evening';

/** Late night 00–05, morning 05–12, afternoon 12–17, evening 17–24. */
export const slotPeriod = (time: string): SlotPeriod => {
  const hour = Number(to24(time).slice(0, 2));
  return hour < 5 ? 'lateNight' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
};

export const SLOT_PERIODS: readonly SlotPeriod[] = ['lateNight', 'morning', 'afternoon', 'evening'];

/** The month grid: weeks start on Sunday; null fills the days before the 1st. */
export function monthCells(year: number, month: number): (string | null)[] {
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  return [
    ...Array.from({ length: first.getDay() }, () => null),
    ...Array.from({ length: days }, (_, index) => isoDate(new Date(year, month, index + 1))),
  ];
}

/* -------------------------------- schedule -------------------------------- */

export type ReservationTable = { id: string; seats: number; zone: string; label: string };

export type FieldOption = { value: string; label: string };

export type ReservationField = {
  id: string;
  type: string;
  label: string;
  options: FieldOption[];
  required: boolean;
  placeholder: string;
  defaultValue: string;
  isCustomer: boolean;
  /** Added by the app (the email the web asks for), not part of the schedule. */
  added?: boolean;
};

export type RawFormField = Loose;

export type ReservationSchedule = {
  reservationScheduleId: number | string | null;
  scheduleType: string;
  xAxis: unknown[];
  yAxis: unknown[];
  formFields: RawFormField[];
  reservationName: string;
};

const isActive = (item: unknown) => String(pick(item, 'isActive', 'IsActive')) === '1' || pick(item, 'isActive') === true;

const servesOutlet = (item: unknown, ours: number) => {
  const ids = list(pick(item, 'selectedOutletIds', 'SelectedOutletIds'));
  return ids.length === 0 || ids.some(id => outletNumber(id) === ours);
};

const isFloorplan = (item: unknown) => String(pick(item, 'scheduleType', 'ScheduleType') ?? '').toLowerCase() === 'floorplan';

/** The schedule list out of a GetReservationSchedules answer. */
export const scheduleItems = (response: unknown): unknown[] =>
  list(pick(pick(response, 'data'), 'items') ?? pick(response, 'items'));

/** The active schedule for this outlet: a weekly one first, else a floorplan. */
export function pickSchedule(items: readonly unknown[], outletId: unknown): ReservationSchedule | null {
  const ours = outletNumber(outletId);
  const usable = items.filter(item => isActive(item) && servesOutlet(item, ours));
  const chosen = usable.find(item => !isFloorplan(item)) ?? usable.find(isFloorplan);
  if (!chosen) {
    return null;
  }
  return {
    reservationScheduleId: (pick(chosen, 'reservationScheduleId', 'ReservationScheduleId', 'id', 'Id') ?? null) as
      | number
      | string
      | null,
    scheduleType: String(pick(chosen, 'scheduleType', 'ScheduleType') ?? 'weekly'),
    xAxis: list(pick(chosen, 'xAxis', 'XAxis')),
    yAxis: list(pick(chosen, 'yAxis', 'YAxis')),
    formFields: list(pick(chosen, 'formFields', 'FormFields')) as RawFormField[],
    reservationName: String(pick(chosen, 'reservationName', 'ReservationName') ?? ''),
  };
}

/** The tables this outlet can seat at, from the schedule's rows. */
export function scheduleTables(schedule: ReservationSchedule, outletId: unknown): ReservationTable[] {
  const ours = outletNumber(outletId);
  return schedule.yAxis
    .filter(table => {
      const own = pick(table, 'outletId', 'OutletId');
      return own === undefined || own === '' || outletNumber(own) === ours;
    })
    .map((table, index) => {
      const capacity = Number(pick(table, 'capacity', 'Capacity'));
      return {
        id: String(pick(table, 'id', 'Id') ?? ''),
        seats: capacity > 0 ? capacity : 12,
        zone: String(pick(table, 'floorName', 'FloorName') || 'Main'),
        label: String(pick(table, 'label', 'Label') || `Table ${index + 1}`),
      };
    });
}

const HIDDEN_FIELDS = new Set(['attributeGroup', 'attributeGroupAttributes']);

const DEFAULT_FIELDS: RawFormField[] = [
  { id: 'customer', type: 'text', label: 'Customer' },
  { id: 'phone', type: 'text', label: 'Phone Number' },
  { id: 'note', type: 'text', label: 'Note' },
];

export const EMAIL_FIELD_ID = 'customer_email';

const fieldOptions = (raw: unknown): FieldOption[] =>
  list(raw).map(option =>
    option && typeof option === 'object'
      ? {
          value: String(pick(option, 'value', 'Value', 'id', 'Id') ?? ''),
          label: String(pick(option, 'label', 'Label', 'name', 'Name', 'value', 'Value') ?? ''),
        }
      : { value: String(option), label: String(option) },
  );

/** The details form: the schedule's fields (or the defaults), in order, with the email the web adds. */
export function formFieldsFor(rawFields: readonly RawFormField[]): ReservationField[] {
  const visible = rawFields.filter(field => !HIDDEN_FIELDS.has(String(pick(field, 'id', 'Id'))));
  const source = visible.length ? visible : DEFAULT_FIELDS;

  const fields: ReservationField[] = [...source]
    .map((field, index) => ({ field, index, order: Number(pick(field, 'displayOrder', 'DisplayOrder')) }))
    .sort((a, b) => (Number.isFinite(a.order) ? a.order : 1e9) - (Number.isFinite(b.order) ? b.order : 1e9) || a.index - b.index)
    .map(({ field }) => {
      const id = String(pick(field, 'id', 'Id') ?? '');
      const required = pick(field, 'isRequired', 'IsRequired');
      return {
        id,
        type: String(pick(field, 'type', 'Type') ?? 'text').toLowerCase() || 'text',
        label: String(pick(field, 'label', 'Label') ?? id),
        options: fieldOptions(pick(field, 'options', 'Options')),
        required: typeof required === 'boolean' ? required : id === 'customer' || id === 'phone',
        placeholder: String(pick(field, 'placeholder', 'Placeholder') ?? ''),
        defaultValue: String(pick(field, 'defaultValue', 'DefaultValue') ?? ''),
        isCustomer: id === 'customer' || pick(field, 'customer') === true || pick(field, 'isCustomer') === true,
      };
    });

  const hasCustomer = fields.some(field => field.isCustomer);
  const hasEmail = fields.some(field => field.type === 'email' || field.id === EMAIL_FIELD_ID);
  if (hasCustomer && !hasEmail) {
    const after = fields.findIndex(field => field.id === 'phone');
    const at = (after >= 0 ? after : fields.findIndex(field => field.isCustomer)) + 1;
    fields.splice(at, 0, {
      id: EMAIL_FIELD_ID,
      type: 'email',
      label: 'Email Address',
      options: [],
      required: true,
      placeholder: 'you@example.com',
      defaultValue: '',
      isCustomer: false,
      added: true,
    });
  }
  return fields;
}

/* ------------------------------ availability ------------------------------ */

export type Booking = Loose;

/** GetReservations: the week's bookings, or the message to show. */
export function readAvailability(response: unknown): { bookings: Booking[] } | { error: string } {
  if (pick(response, 'success') === true || pick(response, 'msgCode') === 'GENERAL_SUCCESS') {
    const data = pick(response, 'data');
    return { bookings: Array.isArray(data) ? (data as Booking[]) : [] };
  }
  return {
    error: String(pick(response, 'message') || pick(response, 'msgDescription') || AVAILABILITY_FAILED),
  };
}

export const AVAILABILITY_FAILED = "Couldn't check availability. Please try again.";

const CANCELLED = /cancel|reject|declin/i;

/** The table ids already taken at this date and time; cancelled and rejected bookings don't count. */
export function busyTables(bookings: readonly Booking[], date: string, time: string): Set<string> {
  const at = to24(time);
  return new Set(
    bookings
      .filter(
        booking =>
          pick(booking, 'date') === date &&
          to24(String(pick(booking, 'time') ?? '')) === at &&
          !CANCELLED.test(String(pick(booking, 'status') ?? '')),
      )
      .map(booking => String(pick(booking, 'tableId') ?? '')),
  );
}

/** The first table big enough for the party that isn't taken. */
export const chooseTable = (
  tables: readonly ReservationTable[],
  guests: number,
  busy: ReadonlySet<string>,
): ReservationTable | null => tables.find(table => table.seats >= guests && !busy.has(table.id)) ?? null;

/** A time is Booked when every table big enough for the party is taken then. */
export const isSlotBooked = (tables: readonly ReservationTable[], guests: number, busy: ReadonlySet<string>): boolean =>
  tables.filter(table => table.seats >= guests).every(table => busy.has(table.id));

/* --------------------------------- details -------------------------------- */

export type DetailsError = 'nameShort' | 'phoneShort' | 'emailInvalid' | 'required';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The first problem per shown field; an empty object means the details are good. */
export function validateDetails(
  fields: readonly ReservationField[],
  values: Readonly<Record<string, string>>,
): Record<string, DetailsError> {
  const errors: Record<string, DetailsError> = {};
  for (const field of fields) {
    const value = (values[field.id] ?? '').trim();
    if (field.id === 'customer') {
      if (field.required && value.length < 2) {
        errors[field.id] = 'nameShort';
      }
    } else if (field.id === 'phone') {
      if (field.required && value.replace(/\D/g, '').length < 7) {
        errors[field.id] = 'phoneShort';
      }
    } else if (field.type === 'email') {
      if (value && !EMAIL.test(value)) {
        errors[field.id] = 'emailInvalid';
      } else if (field.required && !value) {
        errors[field.id] = 'required';
      }
    } else if (field.required && !value) {
      errors[field.id] = 'required';
    }
  }
  return errors;
}

/** Fields the request sends on their own, not as "label: value" in the notes. */
const BUILT_IN_FIELDS = new Set(['customer', 'phone', 'note', EMAIL_FIELD_ID]);

export type ReservationInput = {
  scheduleId: number;
  schedule: ReservationSchedule;
  fields: readonly ReservationField[];
  values: Readonly<Record<string, string>>;
  /** The account's details; used for name and phone when their inputs are hidden. */
  account: { name: string; phone: string; email: string } | null;
  hideContactInputs: boolean;
  date: string;
  time: string;
  guests: number;
  occasion: string;
  storeOutletId: string;
  outletName: string;
  durationMinutes: number;
  storeReservationName?: string;
};

export type ReservationValues = {
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  request: string;
  allFormValues: Record<string, string | number>;
  notes: string;
};

/** What the details form says, in the shapes CreateReservations wants. */
export function reservationValues(input: ReservationInput): ReservationValues {
  const value = (id: string) => (input.values[id] ?? '').trim();
  const guestName = input.hideContactInputs && input.account ? input.account.name : value('customer');
  const guestPhone = input.hideContactInputs && input.account ? input.account.phone : value('phone');
  const request = value('note');
  const guestEmail = value(EMAIL_FIELD_ID) || input.account?.email || '';

  const allFormValues: Record<string, string | number> = {};
  for (const field of input.fields) {
    const raw = value(field.id);
    if (!raw) {
      continue;
    }
    allFormValues[`form_${field.id}`] =
      field.type === 'number' && field.id !== 'phone' && Number.isFinite(Number(raw)) ? Number(raw) : raw;
  }

  const custom = input.fields
    .filter(field => !BUILT_IN_FIELDS.has(field.id) && value(field.id))
    .map(field => `${field.label}: ${value(field.id)}`);
  const notes = [
    guestName && `Name: ${guestName}`,
    `Guests: ${input.guests}`,
    input.occasion && `Occasion: ${input.occasion}`,
    request && `Request: ${request}`,
    ...custom,
  ]
    .filter(Boolean)
    .join(' | ');

  return { guestName, guestPhone, guestEmail, request, allFormValues, notes };
}

/** The CreateReservations body, field for field as the web sends it. */
export function createReservationBody(input: ReservationInput, values = reservationValues(input)) {
  const { guestName, guestPhone, guestEmail, allFormValues, notes } = values;
  const formFields: Loose[] = input.schedule.formFields.map(field => ({
    ...field,
    outletId: (pick(field, 'outletId') as string | undefined) || input.storeOutletId,
    value: allFormValues[`form_${String(pick(field, 'id') ?? '')}`] ?? '',
  }));
  if (input.fields.some(field => field.added)) {
    formFields.push({
      id: EMAIL_FIELD_ID,
      type: 'email',
      label: 'Email Address',
      isRequired: true,
      displayOrder: input.schedule.formFields.length + 1,
      outletId: input.storeOutletId,
      value: guestEmail,
    });
  }

  return {
    reservationScheduleId: input.scheduleId,
    sendEmail: false,
    reservations: [
      {
        tableId: '',
        tableName: '',
        floorId: '',
        floorName: '',
        slotId: slotIdFor(input.time),
        time: input.time,
        startTime: to24(input.time),
        durationMinutes: input.durationMinutes,
        date: input.date,
        outletId: input.storeOutletId,
        outletName: input.outletName,
        notes,
        formValues: {
          form_attributeGroup: '',
          form_attributeGroupAttributes: [],
          form_customer_email: guestEmail,
          ...allFormValues,
          form_customer: guestName,
          form_phone: guestPhone,
        },
        reservationDateRange: { startDate: input.date, endDate: input.date },
        reservationAttributes: { groupId: '', attributeIds: [] },
        reservationFormFields: formFields,
        reservationName: input.schedule.reservationName || input.storeReservationName || 'Weekly',
        scheduleType: input.schedule.scheduleType,
      },
    ],
  };
}

/* ------------------------------ the answer -------------------------------- */

export type ReservationStatus = 'confirmed' | 'rejected' | 'pending';

const REJECTED = new Set(['rejected', 'declined', 'cancelled', 'canceled']);

/** A booking status word, as the web reads it. */
export const statusOf = (word: unknown, acceptAccepted = false): ReservationStatus => {
  const value = String(word ?? '').toLowerCase();
  if (value === 'confirmed' || (acceptAccepted && value === 'accepted')) {
    return 'confirmed';
  }
  return REJECTED.has(value) ? 'rejected' : 'pending';
};

export type CreateOutcome =
  | { kind: 'error'; message: string }
  | {
      kind: ReservationStatus;
      id: string;
      date: string;
      time: string;
      tableId: string;
      tableName: string;
      reason: string;
    };

export const CREATE_FAILED = "We couldn't complete your reservation.";
export const CREATE_NO_ID = 'Reservation was created but no id was returned.';

/** CreateReservations' answer: an error to show, or the new reservation and its status. */
export function readCreateResult(response: unknown, date: string, time: string): CreateOutcome {
  if (pick(response, 'success') !== true) {
    return { kind: 'error', message: String(pick(response, 'message') || CREATE_FAILED) };
  }
  const data = (pick(response, 'data') ?? {}) as Loose;
  const booking = (list(pick(data, 'bookings'))[0] ?? {}) as Loose;
  const id = String(pick(data, 'reservationId') ?? pick(booking, 'reservationId') ?? pick(booking, 'id') ?? '');
  if (!id) {
    return { kind: 'error', message: CREATE_NO_ID };
  }
  return {
    kind: statusOf(pick(booking, 'status') || pick(data, 'status') || 'Pending'),
    id,
    date: String(pick(booking, 'date') || date),
    time: String(pick(booking, 'time') || time),
    tableId: String(pick(booking, 'tableId') ?? ''),
    tableName: String(pick(booking, 'tableName') ?? ''),
    reason: String(pick(booking, 'reason') || pick(data, 'reason') || pick(data, 'message') || ''),
  };
}

export type ReservationAnswer = { status: 'confirmed' | 'rejected'; reason: string; tables: unknown[] };

/** The hub's siteHash can arrive with "+" decoded to a space. */
const sameSite = (a: unknown, b: string) => String(a ?? '').replace(/ /g, '+') === b.replace(/ /g, '+');

/**
 * ReservationPlaced is sent to everyone: someone booked at this restaurant
 * when it names its siteHash (as the web checks). One that names none is not
 * taken as ours.
 */
export function isPlacedHere(payload: unknown, siteHash: string): boolean {
  const site = pick(payload, 'siteHash', 'SiteHash');
  return Boolean(site) && sameSite(site, siteHash);
}

/**
 * A hub event about our reservation: hub A's ReservationStatus or hub B's
 * ReservationStatusUpdated. statusId 2 confirms and 3 rejects; anything else,
 * or an event for another restaurant or reservation, is null.
 */
export function readHubStatus(
  payload: unknown,
  hub: 'reservations' | 'tracking',
  ours: { siteHash: string; reservationId: string },
): ReservationAnswer | null {
  if (!sameSite(pick(payload, 'siteHash', 'SiteHash'), ours.siteHash)) {
    return null;
  }
  const ids = [pick(payload, 'reservationId', 'ReservationId')];
  if (hub === 'tracking') {
    ids.push(pick(payload, 'reservationGroupId', 'ReservationGroupId'));
  }
  if (!ids.some(id => id !== undefined && String(id) === ours.reservationId)) {
    return null;
  }
  const statusId = Number(pick(payload, 'statusId', 'StatusId'));
  const tables = list(pick(payload, 'tables', 'Tables'));
  const reason = String((hub === 'reservations' ? pick(payload, 'message') : pick(payload, 'reason')) ?? '');
  if (statusId === 2) {
    return { status: 'confirmed', reason: '', tables };
  }
  if (statusId === 3) {
    return { status: 'rejected', reason, tables };
  }
  return null;
}

/** On (re)connect: our reservation's row in the week's bookings, if it has been answered. */
export function catchUpStatus(bookings: readonly Booking[], reservationId: string): ReservationAnswer | null {
  const found = bookings.find(booking =>
    ['id', 'reservationId', 'reservationGroupId'].some(
      key => pick(booking, key) !== undefined && String(pick(booking, key)) === reservationId,
    ),
  );
  if (!found) {
    return null;
  }
  const status = statusOf(pick(found, 'status'), true);
  if (status === 'pending') {
    return null;
  }
  const reason =
    status === 'rejected'
      ? String(
          pick(found, 'reason') || pick(found, 'rejectionReason') || pick(found, 'cancelReason') || pick(found, 'notes') || '',
        )
      : '';
  return { status, reason, tables: [] };
}

/* ------------------------------ add to calendar ------------------------------ */

const stamp = (iso: string, minutes: number) => {
  const date = fromIso(iso);
  date.setMinutes(minutes);
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(
    date.getMinutes(),
  )}00`;
};

/** A calendar entry from date + time to 90 minutes later, as Google Calendar's template link. */
export function calendarLink(input: { title: string; date: string; time: string; details: string }): string {
  const start = clockMinutes(to24(input.time)) ?? 0;
  const dates = `${stamp(input.date, start)}/${stamp(input.date, start + 90)}`;
  return (
    'https://calendar.google.com/calendar/render?action=TEMPLATE' +
    `&text=${encodeURIComponent(input.title)}&dates=${dates}&details=${encodeURIComponent(input.details)}`
  );
}
