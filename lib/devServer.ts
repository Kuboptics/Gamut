import { NativeModules } from 'react-native';

// True when the app's code is being served by the dev server on a
// computer (an http:// address), which only ever happens in a development
// build. The App Store app and OTA updates always load their code from a
// file inside the app, so anything gated on this is never seen by
// players. Used instead of __DEV__ alone so development-only tools stay
// available when the dev server runs in production mode
// (`npx expo start --dev-client --no-dev --minify`) for speed testing,
// where __DEV__ is false.
export function isServedFromDevServer(): boolean {
  if (__DEV__) return true;
  try {
    const sourceCode = NativeModules.SourceCode;
    const scriptURL: unknown = sourceCode?.getConstants ? sourceCode.getConstants().scriptURL : sourceCode?.scriptURL;
    return typeof scriptURL === 'string' && scriptURL.startsWith('http');
  } catch {
    return false;
  }
}
