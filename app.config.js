// app.json holds the real config. This file only adjusts two things.
//
// 1. Pins the platforms list. Once react-native-web is installed (for the
// local web preview), Expo silently adds "web" to platforms, which changes
// the runtimeVersion fingerprint, so OTA updates would no longer reach the
// live App Store build. Pinning ios and android here keeps the fingerprint
// exactly as it was. The pin can't live in app.json, because
// `expo start --web` reads app.json directly and refuses to run if web is
// excluded there. The local web preview sets GAMUT_WEB_PREVIEW=1 to add
// web back. Builds and OTA updates never set it.
//
// 2. Makes development builds a separate app, "Gamut Dev", with its own
// bundle identifier and URL scheme, so it can sit on the phone next to
// the App Store or TestFlight app instead of replacing it. The
// "development" profile in eas.json sets APP_VARIANT=development. Store
// builds and OTA updates never set it, so their config (and fingerprint)
// is unchanged.
const IS_DEV_BUILD = process.env.APP_VARIANT === 'development';

module.exports = ({ config }) => ({
  ...config,
  name: IS_DEV_BUILD ? 'Gamut Dev' : config.name,
  scheme: IS_DEV_BUILD ? 'colorhunt-dev' : config.scheme,
  ios: {
    ...config.ios,
    bundleIdentifier: IS_DEV_BUILD ? 'com.kuboptics.gamut.dev' : config.ios.bundleIdentifier,
  },
  platforms: process.env.GAMUT_WEB_PREVIEW === '1' ? ['ios', 'android', 'web'] : ['ios', 'android'],
});
