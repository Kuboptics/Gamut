// Tells Expo's fingerprint (our runtimeVersion policy) to ignore the app's
// version and build numbers. Bumping the version for a new App Store
// release (1.2.0, 1.2.1...) then keeps the same runtime, so one OTA update
// still reaches players on the previous store version. Real native changes
// (a new native module, app.json native settings, the icon) still change
// the fingerprint, as they should.
//
// Setting sourceSkips replaces Expo's default, so the default skip is kept
// here too: it ignores the package.json "ios" and "android" scripts that
// prebuild rewrites on the build server. Without it, the build server's
// fingerprint differs from this computer's and the build stops.
const { SourceSkips } = require('@expo/fingerprint');

/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  sourceSkips: SourceSkips.ExpoConfigVersions | SourceSkips.PackageJsonAndroidAndIosScriptsIfNotContainRun,
};
