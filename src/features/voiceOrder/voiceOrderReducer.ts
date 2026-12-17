import type { Money } from '../../utils/format';
import type { SpeechError, VoiceItem } from './voiceOrderTypes';

/**
 * The voice order screen, one state at a time:
 *
 *   arriving  the waiter walks in and asks how he can help
 *   idle      waiting for the mic
 *   listening the wave moves and he notes each item as it is heard
 *   review    he reads the order back; quantities can change
 *   missed    nothing on the menu was heard; try again
 *
 * After a listen he may also offer what it could have been ("Did you
 * mean…?"); picking one adds it to the order.
 *
 * "Add more" listens again from the review and adds what is said to the
 * order being reviewed. Add to cart then puts that order in the basket in
 * place of what was there (Phase 3).
 */
export type VoicePhase = 'arriving' | 'idle' | 'listening' | 'review' | 'missed';

export type VoiceOrderState = {
  phase: VoicePhase;
  /** What has been heard in this listen. */
  transcript: string;
  /** The items heard so far in this listen, for the notes. */
  heard: VoiceItem[];
  /** The order being reviewed. */
  items: VoiceItem[];
  /** This listen came from Add more: its items join `items`. */
  adding: boolean;
  /** Why the last listen failed (mic refused, no recognizer); null when nothing on the menu was heard. */
  problem: SpeechError | null;
  /** "Did you mean…?" after the last listen: close menu items to add with a tap. */
  suggestions: VoiceItem[];
};

export type VoiceOrderAction =
  | { type: 'arrived' }
  | { type: 'listen' }
  | { type: 'heard'; text: string; items: VoiceItem[] }
  | { type: 'finished'; items: VoiceItem[]; suggestions?: VoiceItem[] }
  | { type: 'failed'; reason?: SpeechError }
  | { type: 'cancel' }
  | { type: 'quantity'; key: string; delta: number }
  | { type: 'remove'; key: string }
  | { type: 'pick'; key: string }
  /** "Not that": one "Did you mean" suggestion goes, or all of them. */
  | { type: 'dismiss'; key: string }
  | { type: 'dismissAll' };

export const MAX_QUANTITY = 20;

export const initialVoiceOrder: VoiceOrderState = {
  phase: 'arriving',
  transcript: '',
  heard: [],
  items: [],
  adding: false,
  problem: null,
  suggestions: [],
};

/** Back on the screen with an order already said: straight to reading it back. */
export const resumeVoiceOrder = (items: VoiceItem[]): VoiceOrderState =>
  items.length > 0 ? { ...initialVoiceOrder, phase: 'review', items } : initialVoiceOrder;

const clamp = (n: number) => Math.min(MAX_QUANTITY, Math.max(0, n));

/** `more` joins `order`: the same key adds to its quantity, a new one goes last. */
export function mergeItems(order: readonly VoiceItem[], more: readonly VoiceItem[]): VoiceItem[] {
  const merged = order.map(item => ({ ...item }));
  for (const item of more) {
    const same = merged.find(m => m.key === item.key);
    if (same) {
      same.quantity = clamp(same.quantity + item.quantity);
    } else {
      merged.push({ ...item, quantity: clamp(item.quantity) });
    }
  }
  return merged;
}

export const orderTotal = (items: readonly VoiceItem[]): Money =>
  items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

const quiet = { transcript: '', heard: [] as VoiceItem[], suggestions: [] as VoiceItem[] };

/** A dish by its name, as the menu can list the same one again under another id. */
const dishName = (name: string) => name.toLowerCase().replace(/\s+/g, ' ').trim();

/** "Did you mean…?" leaves out what is already on the order. */
const notOrdered = (suggestions: readonly VoiceItem[] = [], items: readonly VoiceItem[]) =>
  suggestions.filter(
    offer =>
      !items.some(
        item =>
          (item.productId !== undefined && item.productId === offer.productId) || dishName(item.name) === dishName(offer.name),
      ),
  );

/** The reviewed order after a change: an item at 0 leaves it, and with nothing left he asks again. */
function withItems(state: VoiceOrderState, items: VoiceItem[]): VoiceOrderState {
  const kept = items.filter(item => item.quantity > 0);
  return kept.length > 0 ? { ...state, items: kept } : { ...state, ...quiet, phase: 'idle', items: [] };
}

export function voiceOrderReducer(state: VoiceOrderState, action: VoiceOrderAction): VoiceOrderState {
  switch (action.type) {
    case 'arrived':
      return state.phase === 'arriving' ? { ...state, phase: 'idle' } : state;

    case 'listen':
      if (state.phase === 'listening' || state.phase === 'arriving') {
        return state;
      }
      return {
        ...state,
        ...quiet,
        phase: 'listening',
        problem: null,
        adding: state.phase === 'review' || (state.phase === 'missed' && state.adding),
      };

    case 'heard':
      return state.phase === 'listening' ? { ...state, transcript: action.text, heard: action.items } : state;

    case 'finished':
      if (state.phase !== 'listening') {
        return state;
      }
      if (action.items.length === 0) {
        return { ...state, phase: 'missed', suggestions: notOrdered(action.suggestions, state.adding ? state.items : []) };
      }
      const items = state.adding ? mergeItems(state.items, action.items) : action.items;
      return { ...state, ...quiet, phase: 'review', items, adding: false, suggestions: notOrdered(action.suggestions, items) };

    case 'failed':
      return state.phase === 'listening' ? { ...state, phase: 'missed', problem: action.reason ?? 'other' } : state;

    case 'cancel':
      if (state.phase !== 'listening' && state.phase !== 'missed') {
        return state;
      }
      return {
        ...state,
        ...quiet,
        phase: state.adding && state.items.length > 0 ? 'review' : 'idle',
        adding: false,
      };

    case 'quantity':
      if (state.phase !== 'review') {
        return state;
      }
      return withItems(
        state,
        state.items.map(item =>
          item.key === action.key ? { ...item, quantity: clamp(item.quantity + action.delta) } : item,
        ),
      );

    case 'pick': {
      const picked = state.suggestions.find(item => item.key === action.key);
      if (!picked || (state.phase !== 'review' && state.phase !== 'missed')) {
        return state;
      }
      // After a miss the pick is the order, unless the miss was an Add more.
      const keep = state.phase === 'review' || state.adding;
      return {
        ...state,
        transcript: '',
        heard: [],
        phase: 'review',
        problem: null,
        adding: false,
        items: mergeItems(keep ? state.items : [], [picked]),
        suggestions: state.suggestions.filter(item => item !== picked),
      };
    }

    case 'dismiss':
      return { ...state, suggestions: state.suggestions.filter(item => item.key !== action.key) };

    case 'dismissAll':
      return { ...state, suggestions: [] };

    case 'remove':
      return state.phase === 'review'
        ? withItems(
            state,
            state.items.filter(item => item.key !== action.key),
          )
        : state;
  }
}
