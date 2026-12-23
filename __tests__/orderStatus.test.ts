import { ORDER_STATUS, ORDER_STATUS_NAME, orderStatusName } from '../src/constants/orderStatus';
import { STATUS_ACCEPTED, STATUS_REJECTED } from '../src/features/checkout/hubEvents';
import { STATUS_WAITING } from '../src/features/orders/orderProgress';

describe('ORDER_STATUS (the sale statuses every Buzztill project uses)', () => {
  it('numbers each status as the backend does', () => {
    expect(ORDER_STATUS).toEqual({
      LayBy: 1,
      OnAccount: 2,
      Parked: 3,
      DeliveryUnfulfilled: 4,
      PickUpUnfulfilled: 5,
      Completed: 6,
      LayByCompleted: 7,
      OnAccountCompleted: 8,
      DeliveryCompleted: 9,
      PickUpCompleted: 10,
      Voided: 11,
      InProgress: 12,
      ReturnCompleted: 13,
      ParkedReturn: 14,
      ReturnInProgress: 15,
      ExchangeCompleted: 16,
    });
  });

  it('names each status as the backend does', () => {
    expect(ORDER_STATUS_NAME[ORDER_STATUS.DeliveryUnfulfilled]).toBe('Delivery, unfulfilled');
    expect(ORDER_STATUS_NAME[ORDER_STATUS.ExchangeCompleted]).toBe('Exchange, Completed');
    expect(Object.keys(ORDER_STATUS_NAME)).toHaveLength(16);
  });

  it('reads a status from a number or an id as sent ("12&&_<guid>"), and nothing for one it does not know', () => {
    expect(orderStatusName(11)).toBe('Voided');
    expect(orderStatusName('12&&_9efa-1ea9-4faf-88ed-a48e65b46643')).toBe('In Progress');
    expect(orderStatusName(99)).toBeUndefined();
    expect(orderStatusName(null)).toBeUndefined();
  });

  it("is what the app's own names stand for: a new sale waits In Progress, accepted is Completed, rejected is Voided", () => {
    expect(STATUS_WAITING).toBe(ORDER_STATUS.InProgress);
    expect(STATUS_ACCEPTED).toBe(ORDER_STATUS.Completed);
    expect(STATUS_REJECTED).toBe(ORDER_STATUS.Voided);
  });
});
