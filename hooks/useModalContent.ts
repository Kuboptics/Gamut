import { useEffect, useState } from 'react';

// For a <Modal> whose content should start fresh each time it opens, but
// stay drawn while it animates closed. Without this, the content vanishes
// the instant `visible` turns false and the modal's closing animation
// plays on an empty screen, which looks like it broke.
//
// `shown` turns true as soon as the modal opens, and false only once it
// has finished closing: pass `onDismiss` to the Modal's onDismiss.
export function useModalContent(visible: boolean) {
  const [shown, setShown] = useState(visible);
  // Opening: draw the content right away, in this same render.
  if (visible && !shown) setShown(true);
  // In case the closing animation never reports back, let go after it
  // would have finished.
  useEffect(() => {
    if (visible) return;
    const timer = setTimeout(() => setShown(false), 800);
    return () => clearTimeout(timer);
  }, [visible]);
  return { shown, onDismiss: () => setShown(false) };
}
