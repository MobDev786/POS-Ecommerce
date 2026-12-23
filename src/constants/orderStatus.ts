/**
 * A sale's status (salesOrderStatusID, the "12&&_<guid>" ids the API sends),
 * as the backend numbers them for every Buzztill project: the store
 * management POS and this app alike. The app itself meets In Progress (a new
 * sale waiting for the restaurant), Completed (accepted) and Voided
 * (rejected or cancelled); the rest belong to the POS but can turn up on a
 * sale the app reads back.
 */
export const ORDER_STATUS = {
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
} as const;

export type OrderStatusKey = keyof typeof ORDER_STATUS;
export type OrderStatusId = (typeof ORDER_STATUS)[OrderStatusKey];

/** Each status's display name, as the backend gives it. For logs and support, not shown to customers. */
export const ORDER_STATUS_NAME: Record<OrderStatusId, string> = {
  [ORDER_STATUS.LayBy]: 'LayBy',
  [ORDER_STATUS.OnAccount]: 'On Account',
  [ORDER_STATUS.Parked]: 'Parked',
  [ORDER_STATUS.DeliveryUnfulfilled]: 'Delivery, unfulfilled',
  [ORDER_STATUS.PickUpUnfulfilled]: 'PickUp, unfulfilled',
  [ORDER_STATUS.Completed]: 'Completed',
  [ORDER_STATUS.LayByCompleted]: 'Layby, completed',
  [ORDER_STATUS.OnAccountCompleted]: 'On Account, completed',
  [ORDER_STATUS.DeliveryCompleted]: 'Delivery, completed',
  [ORDER_STATUS.PickUpCompleted]: 'PickUp, completed',
  [ORDER_STATUS.Voided]: 'Voided',
  [ORDER_STATUS.InProgress]: 'In Progress',
  [ORDER_STATUS.ReturnCompleted]: 'Return, completed',
  [ORDER_STATUS.ParkedReturn]: 'Parked, return',
  [ORDER_STATUS.ReturnInProgress]: 'Return, In Progress',
  [ORDER_STATUS.ExchangeCompleted]: 'Exchange, Completed',
};

/** A status's display name from its number or its id as sent ("12&&_<guid>"); undefined for one not in the list. */
export function orderStatusName(id: unknown): string | undefined {
  const number = parseInt(String(id ?? '').split('&&')[0], 10);
  return ORDER_STATUS_NAME[number as OrderStatusId];
}
