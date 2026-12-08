import { createCatchUp } from '../src/features/orders/ordersCatchUp';

describe('createCatchUp', () => {
  it('does not reload on the first visit, which loads the list itself', () => {
    const refetch = jest.fn();
    const catchUp = createCatchUp(refetch);

    catchUp.focused();

    expect(refetch).not.toHaveBeenCalled();
  });

  it('reloads on every later visit, so orders placed elsewhere show', () => {
    const refetch = jest.fn();
    const catchUp = createCatchUp(refetch);

    catchUp.focused();
    catchUp.focused();
    catchUp.focused();

    expect(refetch).toHaveBeenCalledTimes(2);
  });

  it('reloads when the app comes back to the foreground', () => {
    const refetch = jest.fn();
    const catchUp = createCatchUp(refetch);

    catchUp.focused();
    catchUp.appState('background');
    catchUp.appState('active');

    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('does not reload on app states other than coming back', () => {
    const refetch = jest.fn();
    const catchUp = createCatchUp(refetch);

    catchUp.focused();
    catchUp.appState('inactive');
    catchUp.appState('background');

    expect(refetch).not.toHaveBeenCalled();
  });
});
