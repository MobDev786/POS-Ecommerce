import { NativeEventEmitter, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import type { SpeechError, SpeechListener, SpeechSource } from './voiceOrderTypes';

/** Events the native VoiceRecognizer module sends (android/…/VoiceRecognizerModule.kt, ios/…/VoiceRecognizer.swift). */
export const VOICE_EVENTS = {
  /** `{ text: string, final: boolean, alternatives?: string[] }`: the other guesses come with the final text. */
  text: 'VoiceRecognizerText',
  /** `{ level: number }`, 0 to 1 */
  level: 'VoiceRecognizerLevel',
  /** `{ code: SpeechError }` */
  error: 'VoiceRecognizerError',
} as const;

/** Listening falls back to this when the phone cannot recognise the chosen language (Maltese). */
export const FALLBACK_LOCALE = 'en-GB';

/** The recogniser takes this many menu names to listen out for. */
export const MAX_HINTS = 100;

export type NativeVoiceModule = {
  start(locale: string, hints: string[]): void;
  stop(): void;
  abort(): void;
};

type Subscription = { remove(): void };
export type VoiceEvents = {
  addListener(event: string, handler: (payload: any) => void): Subscription;
};

export type NativeSpeechDeps = {
  native: NativeVoiceModule | null;
  events: VoiceEvents | null;
  /** Asks for the microphone; true when allowed. */
  askMic: () => Promise<boolean>;
};

const ERRORS: readonly SpeechError[] = ['noMatch', 'noSpeech', 'denied', 'unavailable', 'other'];
const toError = (code: unknown): SpeechError =>
  ERRORS.includes(code as SpeechError) ? (code as SpeechError) : 'other';

/**
 * The phone's own speech recognition (Android SpeechRecognizer, iOS Speech),
 * through our VoiceRecognizer module. Only the words come back: no audio is
 * recorded or stored.
 */
export class NativeSpeechSource implements SpeechSource {
  /** Bumped by every start, end and abort: events for an older run are dropped. */
  private run = 0;
  private listening = false;
  private subs: Subscription[] = [];

  constructor(private readonly deps: NativeSpeechDeps) {}

  start(listener: SpeechListener, locale: string, hints: readonly string[] = []) {
    this.finish();
    const names = [...new Set(hints.map(hint => hint.trim()).filter(Boolean))].slice(0, MAX_HINTS);
    const run = this.run;
    const { native, events, askMic } = this.deps;
    if (!native || !events) {
      Promise.resolve().then(() => run === this.run && listener.onError('unavailable'));
      return;
    }
    askMic()
      .catch(() => false)
      .then(allowed => {
        if (run !== this.run) {
          return;
        }
        if (!allowed) {
          this.finish();
          listener.onError('denied');
          return;
        }
        let current = locale;
        let heard = false;
        this.subs = [
          events.addListener(VOICE_EVENTS.text, payload => {
            if (run !== this.run) {
              return;
            }
            heard = true;
            const final = Boolean(payload?.final);
            if (final) {
              this.finish();
            }
            const others: unknown[] = Array.isArray(payload?.alternatives) ? payload.alternatives : [];
            const alternatives = others.filter((other): other is string => typeof other === 'string' && other.trim() !== '');
            listener.onText(String(payload?.text ?? ''), final, alternatives);
          }),
          events.addListener(VOICE_EVENTS.level, payload => {
            if (run === this.run) {
              listener.onLevel(Math.min(1, Math.max(0, Number(payload?.level) || 0)));
            }
          }),
          events.addListener(VOICE_EVENTS.error, payload => {
            if (run !== this.run) {
              return;
            }
            const error = toError(payload?.code);
            if (error === 'unavailable' && !heard && current !== FALLBACK_LOCALE) {
              current = FALLBACK_LOCALE;
              native.start(current, names);
              return;
            }
            this.finish();
            listener.onError(error);
          }),
        ];
        this.listening = true;
        native.start(current, names);
      });
  }

  stop() {
    if (this.listening) {
      this.deps.native?.stop();
    }
  }

  abort() {
    if (this.listening) {
      this.deps.native?.abort();
    }
    this.finish();
  }

  private finish() {
    this.run++;
    this.listening = false;
    this.subs.forEach(sub => sub.remove());
    this.subs = [];
  }
}

/** Android asks at runtime; iOS asks inside the module, for the mic and for speech recognition. */
const askMic = async (): Promise<boolean> =>
  Platform.OS !== 'android' ||
  (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)) === PermissionsAndroid.RESULTS.GRANTED;

/**
 * Whether the mic is allowed now, without asking. Android checks; on iOS the
 * module finds out when it starts (and says denied), so it counts as allowed.
 */
export const micAllowed = async (): Promise<boolean> =>
  Platform.OS !== 'android' || PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);

export function createNativeSpeechSource(): SpeechSource {
  const module = NativeModules.VoiceRecognizer as NativeVoiceModule | undefined;
  return new NativeSpeechSource({
    native: module ?? null,
    events: module ? new NativeEventEmitter(NativeModules.VoiceRecognizer) : null,
    askMic,
  });
}
