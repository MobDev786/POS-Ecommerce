import type { VoiceItem, VoiceOrderContext } from './voiceOrderTypes';

/**
 * The order said by voice, kept while the voice screen is closed (to look at
 * the menu, say) so it is still there when it opens again. In memory only:
 * nothing is stored on the phone. Added to the cart, it is cleared.
 */
const drafts = new Map<string, VoiceItem[]>();

/** One draft per restaurant, and per table when ordering at one. */
export const voiceDraftKey = (context: VoiceOrderContext): string =>
  context.type === 'dineIn' ? `dineIn:${context.restaurantId}:${context.tableId}` : `delivery:${context.restaurantId}`;

export const readVoiceDraft = (key: string): VoiceItem[] => drafts.get(key) ?? [];

export function saveVoiceDraft(key: string, items: readonly VoiceItem[]): void {
  if (items.length > 0) {
    drafts.set(key, [...items]);
  } else {
    drafts.delete(key);
  }
}

export const clearVoiceDraft = (key: string): void => {
  drafts.delete(key);
};
