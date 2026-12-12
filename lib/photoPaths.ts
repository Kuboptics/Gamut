// Saved photos live in the app's own documents folder, under
// round-photos/. Their full address looks like
//   file:///var/mobile/Containers/Data/Application/<ID>/Documents/round-photos/123.jpg
// iOS can change that <ID> when a new version of the app is installed
// from the App Store or TestFlight. The files move along with it, but
// any address saved before the update still points at the old folder,
// so the photo shows up blank.
//
// This puts a saved address back together using the app's current
// documents folder, so it always points at where the file is now.
// Kept free of expo-file-system so it can be tested on its own: the
// caller passes in today's folder (Paths.document.uri).

export const PHOTOS_DIRECTORY_NAME = 'round-photos';

const MARKER = `/${PHOTOS_DIRECTORY_NAME}/`;

export function rebasePhotoUri(uri: string, documentUri: string): string {
  const at = uri.lastIndexOf(MARKER);
  // Not one of our saved photos (or already something else entirely):
  // leave it exactly as it is.
  if (at === -1) return uri;
  const fileName = uri.slice(at + MARKER.length);
  if (!fileName) return uri;
  const folder = documentUri.endsWith('/') ? documentUri : `${documentUri}/`;
  return `${folder}${PHOTOS_DIRECTORY_NAME}/${fileName}`;
}
