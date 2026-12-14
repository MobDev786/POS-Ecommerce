import { categoryBusinessTypes } from '../src/services/remote/mappers/stores';

describe('categoryBusinessTypes', () => {
  it('reads Restaurant and Café & Food Truck as one food category, as the web does', () => {
    expect([...categoryBusinessTypes(4)].sort()).toEqual([20, 4].sort());
    expect([...categoryBusinessTypes(20)].sort()).toEqual([20, 4].sort());
  });

  it('keeps any other category to itself', () => {
    expect(categoryBusinessTypes(13)).toEqual([13]);
  });

  it('asks for every type when there is no usable category', () => {
    expect(categoryBusinessTypes(undefined)).toEqual([]);
    expect(categoryBusinessTypes(0)).toEqual([]);
    expect(categoryBusinessTypes(Number.NaN)).toEqual([]);
  });
});
