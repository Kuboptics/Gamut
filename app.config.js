// app.json holds the real config. This file only pins the platforms list.
//
// Why: once react-native-web is installed (for the local web preview),
// Expo silently adds "web" to platforms, which changes the runtimeVersion
// fingerprint, so OTA updates would no longer reach the live App Store
// build. Pinning ios and android here keeps the fingerprint exactly as it
// was. The pin can't live in app.json, because `expo start --web` reads
// app.json directly and refuses to run if web is excluded there.
//
// The local web preview sets GAMUT_WEB_PREVIEW=1 to add web back. Builds
// and OTA updates never set it.
module.exports = ({ config }) => ({
  ...config,
  platforms: process.env.GAMUT_WEB_PREVIEW === '1' ? ['ios', 'android', 'web'] : ['ios', 'android'],
});
