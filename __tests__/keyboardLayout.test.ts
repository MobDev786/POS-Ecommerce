import { keyboardOverlap } from '../src/components/layout/KeyboardAvoider';
import { scrollNeeded } from '../src/components/layout/FormScrollView';

describe('keyboardOverlap', () => {
  it('pads by how far the keyboard reaches into the view', () => {
    expect(keyboardOverlap(900, 600)).toBe(300);
  });

  it('pads nothing when the keyboard sits below the view', () => {
    expect(keyboardOverlap(500, 600)).toBe(0);
  });
});

describe('scrollNeeded', () => {
  it('scrolls a hidden field up, with room for its hint', () => {
    expect(scrollNeeded(700, 650, 24)).toBe(74);
  });

  it('leaves a field that is already clear', () => {
    expect(scrollNeeded(500, 650, 24)).toBe(0);
  });
});
