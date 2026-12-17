import type { VoiceOrderAction } from './voiceOrderReducer';
import type { OrderParser, SpeechSource, VoiceItem } from './voiceOrderTypes';

export type VoiceSessionDeps = {
  source: SpeechSource;
  parser: OrderParser;
  /** The listening language, read when listening starts. */
  locale: () => string;
  dispatch: (action: VoiceOrderAction) => void;
  /** Loudness for the wave, 0 to 1; 0 when listening ends. */
  onLevel: (level: number) => void;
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
export function createVoiceSession({ source, parser, locale, dispatch, onLevel }: VoiceSessionDeps): VoiceSession {
  let listen = 0;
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
      const id = ++listen;
      ended = false;
      dispatch({ type: 'listen' });
      const current = () => !disposed && id === listen;
      source.start(
        {
          onText(text, final) {
            if (!current() || (ended && !final)) {
              return;
            }
            if (final) {
              end();
            }
            Promise.resolve(parser.parse(text)).then(
              (items: VoiceItem[]) => {
                if (!current()) {
                  return;
                }
                if (final) {
                  dispatch({ type: 'finished', items });
                } else if (!ended) {
                  dispatch({ type: 'heard', text, items });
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
      );
    },
    done() {
      if (!ended) {
        source.stop();
      }
    },
    cancel() {
      listen++;
      if (!ended) {
        source.abort();
        end();
      }
      dispatch({ type: 'cancel' });
    },
    dispose() {
      disposed = true;
      if (!ended) {
        source.abort();
        ended = true;
      }
    },
  };
}
