let activeLockCount = 0;

function isInsideScrollableOverlay(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      '[data-modal-scroll], [data-drawer-scroll], [data-radix-popper-content-wrapper], [role="listbox"]'
    )
  );
}

function handleWheelOrTouchMove(e: Event): void {
  if (!isInsideScrollableOverlay(e.target)) {
    e.preventDefault();
  }
}

/**
 * Reference-counted scroll lock that prevents background wheel/touch scrolling
 * without toggling document scrollbar visibility (zero layout shift).
 */
export function acquireScrollLock(): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  if (activeLockCount === 0) {
    window.addEventListener('wheel', handleWheelOrTouchMove, { passive: false });
    window.addEventListener('touchmove', handleWheelOrTouchMove, { passive: false });
  }
  activeLockCount += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeLockCount = Math.max(0, activeLockCount - 1);
    if (activeLockCount === 0) {
      window.removeEventListener('wheel', handleWheelOrTouchMove);
      window.removeEventListener('touchmove', handleWheelOrTouchMove);
    }
  };
}
