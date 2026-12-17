import AVFoundation
import Foundation
import React
import Speech

/// Order by voice: the phone's own speech recognition, words only. Nothing is
/// recorded or stored: the microphone feeds the recognizer and is let go.
///
/// Sends VoiceRecognizerText { text, final, alternatives }, VoiceRecognizerLevel { level }
/// and VoiceRecognizerError { code }, where code is one of noMatch, noSpeech,
/// denied, unavailable, other (src/features/voiceOrder/nativeSpeech.ts).
/// Exported to JS by VoiceRecognizer.m. All work happens on the main queue.
@objc(VoiceRecognizer)
final class VoiceRecognizer: RCTEventEmitter {
  private static let textEvent = "VoiceRecognizerText"
  private static let levelEvent = "VoiceRecognizerLevel"
  private static let errorEvent = "VoiceRecognizerError"

  /// Nothing heard this long after starting: no speech.
  private static let waitForSpeech: TimeInterval = 8
  /// This long without new words after some were heard: the order is done.
  private static let silenceAfterSpeech: TimeInterval = 2
  /// After stop, how long to wait for the recognizer's final text.
  private static let waitForFinal: TimeInterval = 3
  private static let levelEvery: CFTimeInterval = 0.06

  private let engine = AVAudioEngine()
  private var recognizer: SFSpeechRecognizer?
  private var request: SFSpeechAudioBufferRecognitionRequest?
  private var task: SFSpeechRecognitionTask?
  private var timer: Timer?
  private var tapInstalled = false
  private var sessionActive = false
  private var hasListeners = false
  /// Bumped on every start and release: callbacks for an older run are dropped.
  private var run = 0
  private var lastText = ""
  private var lastLevelAt: CFTimeInterval = 0

  override static func requiresMainQueueSetup() -> Bool { false }

  override func supportedEvents() -> [String]! {
    [Self.textEvent, Self.levelEvent, Self.errorEvent]
  }

  override func startObserving() { hasListeners = true }
  override func stopObserving() { hasListeners = false }

  /// `hints`: the menu's names, given to the recognizer as contextual strings.
  @objc(start:hints:)
  func start(_ locale: String, hints: [String]?) {
    let names = (hints ?? []).filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
    DispatchQueue.main.async { self.begin(locale, hints: names) }
  }

  /// Stop listening; what was heard arrives as the final text.
  @objc func stop() {
    DispatchQueue.main.async { self.finishListening() }
  }

  /// Stop listening and send nothing more.
  @objc func abort() {
    DispatchQueue.main.async { self.teardown() }
  }

  // MARK: - Listening

  private func begin(_ locale: String, hints: [String]) {
    teardown()
    let run = self.run
    guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: locale)), recognizer.isAvailable else {
      sendError("unavailable")
      return
    }
    askPermission { allowed in
      guard run == self.run else { return }
      guard allowed else {
        self.sendError("denied")
        return
      }
      self.listen(with: recognizer, hints: hints, run: run)
    }
  }

  /// Speech recognition first, then the microphone; completes on the main queue.
  private func askPermission(_ completion: @escaping (Bool) -> Void) {
    SFSpeechRecognizer.requestAuthorization { status in
      DispatchQueue.main.async {
        guard status == .authorized else {
          completion(false)
          return
        }
        AVAudioSession.sharedInstance().requestRecordPermission { granted in
          DispatchQueue.main.async { completion(granted) }
        }
      }
    }
  }

  private func listen(with recognizer: SFSpeechRecognizer, hints: [String], run: Int) {
    let session = AVAudioSession.sharedInstance()
    do {
      try session.setCategory(.record, mode: .measurement, options: .duckOthers)
      try session.setActive(true, options: .notifyOthersOnDeactivation)
      sessionActive = true
    } catch {
      teardown()
      sendError("other")
      return
    }

    let request = SFSpeechAudioBufferRecognitionRequest()
    request.shouldReportPartialResults = true
    request.contextualStrings = hints
    if #available(iOS 16, *) {
      request.addsPunctuation = true
    }
    self.recognizer = recognizer
    self.request = request
    lastText = ""

    let input = engine.inputNode
    let format = input.outputFormat(forBus: 0)
    guard format.sampleRate > 0, format.channelCount > 0 else {
      teardown()
      sendError("unavailable")
      return
    }
    input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
      request.append(buffer)
      let level = Self.level(of: buffer)
      DispatchQueue.main.async { self?.sendLevel(level, run: run) }
    }
    tapInstalled = true
    engine.prepare()
    do {
      try engine.start()
    } catch {
      teardown()
      sendError("other")
      return
    }

    task = recognizer.recognitionTask(with: request) { [weak self] result, error in
      DispatchQueue.main.async { self?.handle(result, error, run: run) }
    }
    arm(after: Self.waitForSpeech, run: run)
  }

  private func handle(_ result: SFSpeechRecognitionResult?, _ error: Error?, run: Int) {
    guard run == self.run, task != nil else { return }
    if let result {
      let text = result.bestTranscription.formattedString.trimmingCharacters(in: .whitespacesAndNewlines)
      if result.isFinal {
        // The other guesses, so the app can pick the one that fits the menu.
        let others = result.transcriptions.dropFirst()
          .map { $0.formattedString.trimmingCharacters(in: .whitespacesAndNewlines) }
          .filter { !$0.isEmpty }
        deliver(text.isEmpty ? lastText : text, alternatives: Array(others))
        return
      }
      if !text.isEmpty, text != lastText {
        lastText = text
        sendText(text, final: false)
        arm(after: Self.silenceAfterSpeech, run: run)
      }
    }
    if error != nil {
      deliver(lastText)
    }
  }

  /// Ends the run with the final text, or noMatch when nothing was heard.
  private func deliver(_ text: String, alternatives: [String] = []) {
    teardown()
    if text.isEmpty {
      sendError("noMatch")
    } else {
      sendText(text, final: true, alternatives: alternatives)
    }
  }

  /// No speech at all: noSpeech. Some speech, then quiet: the order is done.
  private func arm(after interval: TimeInterval, run: Int) {
    timer?.invalidate()
    timer = Timer.scheduledTimer(withTimeInterval: interval, repeats: false) { [weak self] _ in
      guard let self, run == self.run, self.request != nil else { return }
      if self.lastText.isEmpty {
        self.teardown()
        self.sendError("noSpeech")
      } else {
        self.finishListening()
      }
    }
  }

  /// Stops the microphone and asks the recognizer for its final text.
  private func finishListening() {
    guard let request else { return }
    stopAudio()
    request.endAudio()
    let run = self.run
    timer?.invalidate()
    timer = Timer.scheduledTimer(withTimeInterval: Self.waitForFinal, repeats: false) { [weak self] _ in
      guard let self, run == self.run, self.task != nil else { return }
      self.deliver(self.lastText)
    }
  }

  private func stopAudio() {
    if engine.isRunning {
      engine.stop()
    }
    if tapInstalled {
      engine.inputNode.removeTap(onBus: 0)
      tapInstalled = false
    }
  }

  private func teardown() {
    run += 1
    timer?.invalidate()
    timer = nil
    stopAudio()
    request?.endAudio()
    request = nil
    task?.cancel()
    task = nil
    recognizer = nil
    if sessionActive {
      try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
      sessionActive = false
    }
  }

  // MARK: - Events

  /// Loudness of one buffer, 0 to 1: about -50 dB is silence, -10 dB loud speech.
  private static func level(of buffer: AVAudioPCMBuffer) -> Float {
    guard let samples = buffer.floatChannelData?[0], buffer.frameLength > 0 else { return 0 }
    let count = Int(buffer.frameLength)
    var sum: Float = 0
    for i in 0..<count {
      sum += samples[i] * samples[i]
    }
    let decibels = 20 * log10(max(sqrt(sum / Float(count)), 1e-7))
    return min(1, max(0, (decibels + 50) / 40))
  }

  private func sendLevel(_ level: Float, run: Int) {
    guard run == self.run, request != nil else { return }
    let now = CACurrentMediaTime()
    guard now - lastLevelAt >= Self.levelEvery else { return }
    lastLevelAt = now
    send(Self.levelEvent, ["level": level])
  }

  private func sendText(_ text: String, final: Bool, alternatives: [String] = []) {
    send(Self.textEvent, ["text": text, "final": final, "alternatives": alternatives])
  }

  private func sendError(_ code: String) {
    send(Self.errorEvent, ["code": code])
  }

  private func send(_ event: String, _ body: [String: Any]) {
    if hasListeners {
      sendEvent(withName: event, body: body)
    }
  }
}
