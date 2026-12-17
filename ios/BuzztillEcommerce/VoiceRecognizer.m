#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

// Exports VoiceRecognizer.swift to JS as NativeModules.VoiceRecognizer.
@interface RCT_EXTERN_MODULE(VoiceRecognizer, RCTEventEmitter)

RCT_EXTERN_METHOD(start:(NSString *)locale)
RCT_EXTERN_METHOD(stop)
RCT_EXTERN_METHOD(abort)

@end
