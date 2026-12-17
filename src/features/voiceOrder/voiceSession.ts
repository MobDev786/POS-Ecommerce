import type { VoiceOrderAction } from './voiceOrderReducer';
import type { OrderParser, SpeechSource, VoiceItem } from './voiceOrderTypes';

export type VoiceSessionDeps = {
  source: SpeechSource;
  parser: OrderParser;
  /** The listening language, read when listening starts. */
  locale: () => string;
  /** The menu's names, read when listening starts: the recogniser listens out for them. */
  hints?: () => readonly string[];
  dispatch: (action: VoiceOrderAction) => void;
  /** Loudness for the wave, 0 to 1; 0 when listening ends. */
  onLevel: (level: number) => void;
  /** How long the complete words stay where they were heard before the order shows. */
  holdMs?: number;
};

export type VoiceSession = {
  listen: () => void;
  /** Done: stop listening and keep what was heard. */
  done: () => void;
  /** Cancel: stop listening and drop it. */
  cancel: () => void;
  dispose: () => void;
};

/**
 * Connects a speech source and a parser to the screen's reducer, outside
 * React so the flow can be tested on its own. Each listen gets a number;
 * anything that arrives for an older listen (a slow parse, a late partial)
 * is dropped.
 */
/** Lower-case words, plurals off ("burgers" is "burger"). */
const wordsOf = (text: string) =>
  (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map(word =>
    word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word,
  );

/**
 * The recogniser's guesses, best first, read against the menu: the one that
 * finds the most items wins, then the one with the most menu words ("chicken
 * burger fries" over "chicken burger price"); otherwise its own best guess.
 */
async function bestGuess(parser: OrderParser, guesses: readonly string[], menuWords: ReadonlySet<string>) {
  const parsed = await Promise.all(guesses.map(guess => Promise.resolve(parser.parse(guess))));
  const score = (i: number) => [parsed[i].length, wordsOf(guesses[i]).filter(word => menuWords.has(word)).length];
  let best = 0;
  for (let i = 1; i < guesses.length; i++) {
    const [items, words] = score(i);
    const [bestItems, bestWords] = score(best);
    if (items > bestItems || (items === bestItems && words > bestWords)) {
      best = i;
    }
  }
  return { text: guesses[best], items: parsed[best] };
}

export function createVoiceSession({ source, parser, locale, hints, dispatch, onLevel, holdMs = 0 }: VoiceSessionDeps): VoiceSession {
  let listen = 0;
  let hold: ReturnType<typeof setTimeout> | null = null;
  const stopHold = () => {
    if (hold) {
      clearTimeout(hold);
      hold = null;
    }
  };
  let ended = true;
  let disposed = false;

  const end = () => {
    ended = true;
    onLevel(0);
  };

  return {
    listen() {
      if (disposed) {
        return;
      }
      stopHold();
      const id = ++listen;
      ended = false;
      dispatch({ type: 'listen' });
      const current = () => !disposed && id === listen;
      const names = hints?.() ?? [];
      const menuWords = new Set(names.flatMap(wordsOf));
      source.start(
        {
          onText(text, final, alternatives) {
            if (!current() || (ended && !final)) {
              return;
            }
            if (final) {
              end();
            }
            const guesses = final ? [...new Set([text, ...(alternatives ?? [])])] : [text];
            bestGuess(parser, guesses, menuWords)
              // Once it has all been said: what else it could have been ("Did you mean…?").
              .then(async ({ text: heard, items }) => ({
                heard,
                items,
                suggestions: final && parser.suggest ? await parser.suggest(heard) : [],
              }))
              .then(
                ({ heard, items, suggestions }: { heard: string; items: VoiceItem[]; suggestions: VoiceItem[] }) => {
                  if (!current()) {
                    return;
                  }
                  if (final) {
                    // The complete words first, where they were heard; then the order.
                    dispatch({ type: 'heard', text: heard, items });
                    const finish = () => {
                      hold = null;
                      if (current()) {
                        dispatch({ type: 'finished', items, suggestions });
                      }
                    };
                    if (items.length > 0 && holdMs > 0) {
                      hold = setTimeout(finish, holdMs);
                    } else {
                      finish();
                    }
                  } else if (!ended) {
                    dispatch({ type: 'heard', text: heard, items });
                  }
                },
                () => {
                  if (current() && final) {
                    dispatch({ type: 'failed' });
                  }
                },
              );
          },
          onLevel(level) {
            if (current() && !ended) {
              onLevel(level);
            }
          },
          onError(reason) {
            if (!current() || ended) {
              return;
            }
            end();
            dispatch({ type: 'failed', reason });
          },
        },
        locale(),
        names,
      );
    },
    done() {
      if (!ended) {
        source.stop();
      }
    },
    cancel() {
      stopHold();
      listen++;
      if (!ended) {
        source.abort();
        end();
      }
      dispatch({ type: 'cancel' });
    },
    dispose() {
      disposed = true;
      stopHold();
      if (!ended) {
        source.abort();
        ended = true;
      }
    },
  };
}
