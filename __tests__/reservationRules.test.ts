import {
  busyTables,
  calendarLink,
  catchUpStatus,
  chooseTable,
  createReservationBody,
  CREATE_FAILED,
  CREATE_NO_ID,
  formFieldsFor,
  isDateOpen,
  isSlotBooked,
  monthCells,
  outletNumber,
  outletTimings,
  pickSchedule,
  readAvailability,
  readCreateResult,
  readHubStatus,
  reservationOutletId,
  reservationValues,
  scheduleTables,
  slotIdFor,
  slotLabel,
  slotPeriod,
  slotsForDate,
  to24,
  validateDetails,
  weekRange,
  type ReservationInput,
  type ReservationSchedule,
} from '../src/features/reservations/reservationRules';

// 2026-12-11 is a Friday (day 5), 2026-12-12 a Saturday (day 6).
const FRIDAY = '2026-12-11';
const SATURDAY = '2026-12-12';
const MORNING_BEFORE = new Date(2026, 11, 1, 9, 0);

const timingsEntry = (timings: unknown[], storeOutletID: unknown = 1) => [{ storeOutletID, timings }];

describe('ids', () => {
  it('compares encrypted outlets by their number', () => {
    expect(outletNumber('1&&_abcd-1234')).toBe(1);
    expect(outletNumber(2)).toBe(2);
    expect(outletNumber('x')).toBe(0);
    expect(outletNumber(-3)).toBe(0);
  });

  it('encrypts a bare outlet id but leaves an encrypted one alone', () => {
    const encrypt = (id: string) => `${id}&&_new`;
    expect(reservationOutletId(1, encrypt)).toBe('1&&_new');
    expect(reservationOutletId('1&&_old', encrypt)).toBe('1&&_old');
  });
});

describe('times', () => {
  it('converts 12-hour labels to 24-hour times', () => {
    expect(to24('6:30 PM')).toBe('18:30');
    expect(to24('12:00 AM')).toBe('00:00');
    expect(to24('12:15 PM')).toBe('12:15');
    expect(to24('9:05 AM')).toBe('09:05');
    expect(to24('18:30')).toBe('18:30');
  });

  it('builds the slot id the web sends', () => {
    expect(slotIdFor('6:30 PM')).toBe('wh_1830');
    expect(slotIdFor('12:00 AM')).toBe('wh_0000');
  });

  it('labels minutes on a 12-hour clock', () => {
    expect(slotLabel(18 * 60 + 30)).toBe('6:30 PM');
    expect(slotLabel(0)).toBe('12:00 AM');
    expect(slotLabel(12 * 60)).toBe('12:00 PM');
  });

  it('spans Monday to Sunday for the availability window', () => {
    expect(weekRange(FRIDAY)).toEqual({ startDate: '2026-12-07', endDate: '2026-12-13' });
    expect(weekRange('2026-12-13')).toEqual({ startDate: '2026-12-07', endDate: '2026-12-13' });
    expect(weekRange('2026-12-14')).toEqual({ startDate: '2026-12-14', endDate: '2026-12-20' });
  });

  it('groups times into late night, morning, afternoon and evening', () => {
    expect(['1:00 AM', '5:00 AM', '12:00 PM', '5:00 PM'].map(slotPeriod)).toEqual([
      'lateNight',
      'morning',
      'afternoon',
      'evening',
    ]);
  });

  it('lays a month out in Sunday-first weeks', () => {
    const cells = monthCells(2026, 11); // December 2026 starts on a Tuesday.
    expect(cells.slice(0, 3)).toEqual([null, null, '2026-12-01']);
    expect(cells.filter(Boolean)).toHaveLength(31);
  });
});

describe('opening hours into slots', () => {
  it('steps through a normal range by its interval', () => {
    const timings = outletTimings(timingsEntry([{ day: 5, intervalMinutes: 60, ranges: [{ open: '10:00', close: '13:00' }] }]), 1);
    expect(slotsForDate(timings, FRIDAY, MORNING_BEFORE)).toEqual(['10:00 AM', '11:00 AM', '12:00 PM']);
  });

  it('runs an overnight range to midnight and gives the next day its early hours', () => {
    const timings = outletTimings(
      timingsEntry([{ day: 5, intervalMinutes: 30, ranges: [{ open: '22:00', close: '02:00' }] }]),
      1,
    );
    expect(slotsForDate(timings, FRIDAY, MORNING_BEFORE)).toEqual(['10:00 PM', '10:30 PM', '11:00 PM', '11:30 PM']);
    expect(slotsForDate(timings, SATURDAY, MORNING_BEFORE)).toEqual(['12:00 AM', '12:30 AM', '1:00 AM', '1:30 AM']);
  });

  it('merges a day with the previous night, without duplicates, in order', () => {
    const timings = outletTimings(
      timingsEntry([
        { day: 5, intervalMinutes: 60, ranges: [{ open: '18:00', close: '02:00' }] },
        { day: 6, intervalMinutes: 60, ranges: [{ open: '01:00', close: '03:00' }] },
      ]),
      1,
    );
    expect(slotsForDate(timings, SATURDAY, MORNING_BEFORE)).toEqual(['12:00 AM', '1:00 AM', '2:00 AM']);
  });

  it('only offers times still ahead on today', () => {
    const timings = outletTimings(timingsEntry([{ day: 5, intervalMinutes: 60, ranges: [{ open: '10:00', close: '14:00' }] }]), 1);
    expect(slotsForDate(timings, FRIDAY, new Date(2026, 11, 11, 11, 0))).toEqual(['12:00 PM', '1:00 PM']);
  });

  it('ignores ranges with no interval or equal open and close, and reads PascalCase', () => {
    const timings = outletTimings(
      [
        {
          StoreOutletID: '2&&_x',
          Timings: [
            { Day: 5, IntervalMinutes: 0, Ranges: [{ Open: '10:00', Close: '12:00' }] },
            { Day: 6, IntervalMinutes: 60, Ranges: [{ Open: '10:00', Close: '10:00' }] },
            { Day: 1, IntervalMinutes: 60, Ranges: [{ Open: '09:00', Close: '10:00' }] },
          ],
        },
      ],
      2,
    );
    expect(timings).toEqual([{ day: 1, interval: 60, ranges: [{ open: 540, close: 600, overnight: false }] }]);
  });

  it('picks the outlet by number, or the first entry without one', () => {
    const entries = [
      { storeOutletID: 1, timings: [{ day: 1, intervalMinutes: 60, ranges: [{ open: '09:00', close: '10:00' }] }] },
      { storeOutletID: 2, timings: [{ day: 2, intervalMinutes: 60, ranges: [{ open: '09:00', close: '10:00' }] }] },
    ];
    expect(outletTimings(entries, '2&&_guid')[0].day).toBe(2);
    expect(outletTimings(entries, '')[0].day).toBe(1);
  });

  it('opens a date on its own hours or on last night running past midnight', () => {
    const timings = outletTimings(
      timingsEntry([{ day: 5, intervalMinutes: 60, ranges: [{ open: '20:00', close: '01:00' }] }]),
      1,
    );
    expect(isDateOpen(timings, FRIDAY)).toBe(true);
    expect(isDateOpen(timings, SATURDAY)).toBe(true);
    expect(isDateOpen(timings, '2026-12-13')).toBe(false);
  });
});

const rawSchedule = (overrides: Record<string, unknown> = {}) => ({
  id: 7,
  reservationScheduleId: 7,
  isActive: 1,
  scheduleType: 'weekly',
  reservationName: 'Dinner',
  selectedOutletIds: ['1&&_aaa'],
  yAxis: [
    { id: 't1', label: 'Window', capacity: 2, floorName: 'Terrace', outletId: '1&&_bbb' },
    { id: 't2', label: '', capacity: null, outletId: '' },
    { id: 't3', label: 'Other outlet', capacity: 6, outletId: '2&&_ccc' },
  ],
  formFields: [],
  ...overrides,
});

describe('the schedule', () => {
  it('prefers an active weekly schedule for this outlet over a floorplan', () => {
    const items = [
      rawSchedule({ id: 1, reservationScheduleId: 1, scheduleType: 'floorplan' }),
      rawSchedule({ id: 2, reservationScheduleId: 2, isActive: '0' }),
      rawSchedule({ id: 3, reservationScheduleId: 3, selectedOutletIds: ['2&&_zzz'] }),
      rawSchedule({ id: 4, reservationScheduleId: 4, isActive: '1' }),
    ];
    expect(pickSchedule(items, 1)?.reservationScheduleId).toBe(4);
  });

  it('falls back to a floorplan, and takes one with no outlets listed', () => {
    const items = [rawSchedule({ reservationScheduleId: 9, scheduleType: 'FloorPlan', selectedOutletIds: [] })];
    expect(pickSchedule(items, 1)).toMatchObject({ reservationScheduleId: 9, scheduleType: 'FloorPlan' });
    expect(pickSchedule([rawSchedule({ isActive: 0 })], 1)).toBeNull();
  });

  it("keeps this outlet's tables, defaulting seats, zone and label", () => {
    const schedule = pickSchedule([rawSchedule()], 1) as ReservationSchedule;
    expect(scheduleTables(schedule, '1&&_mine')).toEqual([
      { id: 't1', seats: 2, zone: 'Terrace', label: 'Window' },
      { id: 't2', seats: 12, zone: 'Main', label: 'Table 2' },
    ]);
  });
});

describe('the details form', () => {
  it('drops the hidden attribute fields and falls back to the defaults', () => {
    const fields = formFieldsFor([{ id: 'attributeGroup' }, { id: 'attributeGroupAttributes' }]);
    expect(fields.map(f => f.id)).toEqual(['customer', 'phone', 'customer_email', 'note']);
    expect(fields.find(f => f.id === 'customer')).toMatchObject({ required: true, isCustomer: true, type: 'text' });
    expect(fields.find(f => f.id === 'note')?.required).toBe(false);
  });

  it('sorts by display order and adds the email after the phone', () => {
    const fields = formFieldsFor([
      { id: 'note', type: 'TEXT', label: 'Note', displayOrder: 3 },
      { id: 'customer', type: 'select', label: 'Customer', displayOrder: 1, isRequired: null },
      { id: 'allergies', type: 'select', label: 'Allergies', displayOrder: 4, isRequired: true, options: ['Nuts', { value: 'g', label: 'Gluten' }] },
      { id: 'phone', type: 'text', label: 'Phone Number', displayOrder: 2 },
    ]);
    expect(fields.map(f => f.id)).toEqual(['customer', 'phone', 'customer_email', 'note', 'allergies']);
    expect(fields[3].type).toBe('text');
    expect(fields[4]).toMatchObject({
      required: true,
      options: [
        { value: 'Nuts', label: 'Nuts' },
        { value: 'g', label: 'Gluten' },
      ],
    });
    expect(fields[2]).toMatchObject({ type: 'email', required: true, added: true, placeholder: 'you@example.com' });
  });

  it("doesn't add an email when the schedule has one", () => {
    const fields = formFieldsFor([
      { id: 'customer', label: 'Customer' },
      { id: 'mail', type: 'email', label: 'Email' },
    ]);
    expect(fields.map(f => f.id)).toEqual(['customer', 'mail']);
  });

  it('checks name length, phone digits, email shape and required fields', () => {
    const fields = formFieldsFor([
      { id: 'customer', displayOrder: 1 },
      { id: 'phone', displayOrder: 2 },
      { id: 'seat', label: 'Seat', isRequired: true, displayOrder: 3 },
      { id: 'note', displayOrder: 4 },
    ]);
    expect(validateDetails(fields, { customer: 'A', phone: '12-34', customer_email: 'nope' })).toEqual({
      customer: 'nameShort',
      phone: 'phoneShort',
      customer_email: 'emailInvalid',
      seat: 'required',
    });
    expect(
      validateDetails(fields, { customer: 'Al', phone: '+356 7912 3456', customer_email: 'a@b.co', seat: 'Bar' }),
    ).toEqual({});
  });
});

describe('availability', () => {
  const bookings = [
    { date: FRIDAY, time: '6:30 PM', tableId: 't1', status: 'Pending' },
    { date: FRIDAY, time: '18:30', tableId: 't2', status: 'Cancelled' },
    { date: FRIDAY, time: '6:30 PM', tableId: 't3', status: 'Rejected by restaurant' },
    { date: SATURDAY, time: '6:30 PM', tableId: 't4', status: 'Confirmed' },
    { date: FRIDAY, time: '7:00 PM', tableId: 't5', status: 'Confirmed' },
  ];
  const tables = [
    { id: 't1', seats: 2, zone: 'Main', label: 'A' },
    { id: 't2', seats: 4, zone: 'Main', label: 'B' },
  ];

  it('counts only live bookings at that exact date and time as busy', () => {
    expect([...busyTables(bookings, FRIDAY, '18:30')]).toEqual(['t1']);
  });

  it('chooses the first free table big enough for the party', () => {
    const busy = busyTables(bookings, FRIDAY, '6:30 PM');
    expect(chooseTable(tables, 2, busy)?.id).toBe('t2');
    expect(chooseTable(tables, 5, busy)).toBeNull();
  });

  it('marks a time Booked once every table that fits is taken', () => {
    expect(isSlotBooked(tables, 3, new Set(['t2']))).toBe(true);
    expect(isSlotBooked(tables, 2, new Set(['t2']))).toBe(false);
  });

  it('reads the answer, or the message to show', () => {
    expect(readAvailability({ success: true, data: bookings })).toEqual({ bookings });
    expect(readAvailability({ msgCode: 'GENERAL_SUCCESS', data: null })).toEqual({ bookings: [] });
    expect(readAvailability({ success: false, message: 'Closed' })).toEqual({ error: 'Closed' });
    expect(readAvailability({})).toEqual({ error: "Couldn't check availability. Please try again." });
  });
});

const schedule: ReservationSchedule = {
  reservationScheduleId: 1,
  scheduleType: 'floorplan',
  xAxis: [],
  yAxis: [],
  formFields: [
    { id: 'customer', type: 'select', label: 'Customer', outletId: '1&&_srv' },
    { id: 'phone', type: 'text', label: 'Phone Number' },
    { id: 'note', type: 'text', label: 'Note' },
    { id: 'kids', type: 'number', label: 'Children' },
  ],
  reservationName: 'Ground Floor',
};

const input = (overrides: Partial<ReservationInput> = {}): ReservationInput => ({
  scheduleId: 1,
  schedule,
  fields: formFieldsFor(schedule.formFields),
  values: { customer: ' Sam Borg ', phone: '+356 7912 3456', note: ' Window ', kids: ' 2 ', customer_email: '' },
  account: null,
  hideContactInputs: false,
  date: FRIDAY,
  time: '6:30 PM',
  guests: 4,
  occasion: 'Birthday',
  storeOutletId: '1&&_mine',
  outletName: 'Main Outlet',
  durationMinutes: 60,
  ...overrides,
});

describe('the reservation request', () => {
  it('writes the notes the restaurant reads', () => {
    expect(reservationValues(input()).notes).toBe(
      'Name: Sam Borg | Guests: 4 | Occasion: Birthday | Request: Window | Children: 2',
    );
    expect(reservationValues(input({ occasion: '', values: { customer: 'Sam' } })).notes).toBe('Name: Sam | Guests: 4');
  });

  it("uses the account's name and phone when their inputs are hidden", () => {
    const values = reservationValues(
      input({ hideContactInputs: true, account: { name: 'Ana Vella', phone: '+35699', email: 'ana@x.mt' } }),
    );
    expect(values).toMatchObject({ guestName: 'Ana Vella', guestPhone: '+35699', guestEmail: 'ana@x.mt' });
  });

  it('sends numbers as numbers and the phone as text', () => {
    expect(reservationValues(input()).allFormValues).toEqual({
      form_customer: 'Sam Borg',
      form_phone: '+356 7912 3456',
      form_note: 'Window',
      form_kids: 2,
    });
  });

  it('builds the CreateReservations body as the web does', () => {
    const body = createReservationBody(input());
    const reservation = body.reservations[0];
    expect(body).toMatchObject({ reservationScheduleId: 1, sendEmail: false });
    expect(reservation).toMatchObject({
      tableId: '',
      slotId: 'wh_1830',
      time: '6:30 PM',
      startTime: '18:30',
      durationMinutes: 60,
      date: FRIDAY,
      outletId: '1&&_mine',
      outletName: 'Main Outlet',
      reservationDateRange: { startDate: FRIDAY, endDate: FRIDAY },
      reservationName: 'Ground Floor',
      scheduleType: 'floorplan',
    });
    expect(reservation.formValues).toMatchObject({
      form_attributeGroup: '',
      form_attributeGroupAttributes: [],
      form_customer_email: '',
      form_customer: 'Sam Borg',
      form_phone: '+356 7912 3456',
      form_kids: 2,
    });
    expect(reservation.reservationFormFields).toEqual([
      { id: 'customer', type: 'select', label: 'Customer', outletId: '1&&_srv', value: 'Sam Borg' },
      { id: 'phone', type: 'text', label: 'Phone Number', outletId: '1&&_mine', value: '+356 7912 3456' },
      { id: 'note', type: 'text', label: 'Note', outletId: '1&&_mine', value: 'Window' },
      { id: 'kids', type: 'number', label: 'Children', outletId: '1&&_mine', value: 2 },
      {
        id: 'customer_email',
        type: 'email',
        label: 'Email Address',
        isRequired: true,
        displayOrder: 5,
        outletId: '1&&_mine',
        value: '',
      },
    ]);
  });
});

describe("the restaurant's answer", () => {
  it('reads a pending, confirmed or rejected booking', () => {
    expect(readCreateResult({ success: true, data: { reservationId: 12, bookings: [{ status: 'Pending' }] } }, FRIDAY, '6:30 PM'))
      .toMatchObject({ kind: 'pending', id: '12', date: FRIDAY, time: '6:30 PM' });
    expect(readCreateResult({ success: true, data: { bookings: [{ id: 'b1', status: 'Confirmed', tableName: 'T4' }] } }, FRIDAY, '6:30 PM'))
      .toMatchObject({ kind: 'confirmed', id: 'b1', tableName: 'T4' });
    expect(readCreateResult({ success: true, data: { reservationId: 3, status: 'Declined', reason: 'Full' } }, FRIDAY, '6:30 PM'))
      .toMatchObject({ kind: 'rejected', reason: 'Full' });
  });

  it('turns success:false or a missing id into an error', () => {
    expect(readCreateResult({ success: false, message: 'Slot gone' }, FRIDAY, '6:30 PM')).toEqual({ kind: 'error', message: 'Slot gone' });
    expect(readCreateResult({ success: false }, FRIDAY, '6:30 PM')).toEqual({ kind: 'error', message: CREATE_FAILED });
    expect(readCreateResult({ success: true, data: {} }, FRIDAY, '6:30 PM')).toEqual({ kind: 'error', message: CREATE_NO_ID });
  });

  const ours = { siteHash: 'ab+cd', reservationId: '12' };

  it('takes statusId 2 and 3 for our reservation from either hub', () => {
    expect(readHubStatus({ siteHash: 'ab+cd', reservationId: 12, statusId: 2, tables: ['T1'] }, 'reservations', ours)).toEqual({
      status: 'confirmed',
      reason: '',
      tables: ['T1'],
    });
    expect(readHubStatus({ siteHash: 'ab cd', reservationGroupId: '12', statusId: 3, reason: 'Full' }, 'tracking', ours)).toEqual({
      status: 'rejected',
      reason: 'Full',
      tables: [],
    });
    expect(readHubStatus({ siteHash: 'ab+cd', reservationId: 12, statusId: 3, message: 'Closed' }, 'reservations', ours)?.reason).toBe(
      'Closed',
    );
  });

  it('ignores other restaurants, other reservations and other statuses', () => {
    expect(readHubStatus({ siteHash: 'other', reservationId: 12, statusId: 2 }, 'reservations', ours)).toBeNull();
    expect(readHubStatus({ siteHash: 'ab+cd', reservationId: 13, statusId: 2 }, 'reservations', ours)).toBeNull();
    expect(readHubStatus({ siteHash: 'ab+cd', reservationGroupId: 12, statusId: 2 }, 'reservations', ours)).toBeNull();
    expect(readHubStatus({ siteHash: 'ab+cd', reservationId: 12, statusId: 1 }, 'reservations', ours)).toBeNull();
  });

  it('catches up from the week of bookings after a reconnect', () => {
    expect(catchUpStatus([{ id: '9', status: 'Confirmed' }, { reservationId: '12', status: 'Accepted' }], '12')).toEqual({
      status: 'confirmed',
      reason: '',
      tables: [],
    });
    expect(catchUpStatus([{ reservationGroupId: 12, status: 'Rejected', rejectionReason: 'Private event' }], '12')).toEqual({
      status: 'rejected',
      reason: 'Private event',
      tables: [],
    });
    expect(catchUpStatus([{ id: '12', status: 'Pending' }], '12')).toBeNull();
    expect(catchUpStatus([], '12')).toBeNull();
  });
});

describe('add to calendar', () => {
  it('books 90 minutes from the reserved time', () => {
    const link = calendarLink({ title: 'Table at Antalya', date: FRIDAY, time: '11:00 PM', details: 'Ref 12' });
    expect(link).toContain('dates=20261211T230000/20261212T003000');
    expect(link).toContain('text=Table%20at%20Antalya');
  });
});
