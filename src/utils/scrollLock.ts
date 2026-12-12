import { useEffect } from 'react';

let activeLocks = 0;
let lockedWithHtmlOverflow = false;
let lockedWithWheelGuard = false;
let savedHtmlOverflowY = '';
let savedHtmlOverscrollY = '';
let savedBodyPaddingRight = '';
let lastTouchX = 0;
let lastTouchY = 0;

function isIosTouchDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function findScrollableAncestor(
  target: EventTarget | null,
  axis: 'y' | 'x'
): HTMLElement | null {
  let el: Element | null =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el instanceof HTMLElement) {
      const style = window.getComputedStyle(el);
      if (axis === 'y') {
        const oy = style.overflowY;
        if (
          (oy === 'auto' || oy === 'scroll') &&
          el.scrollHeight > el.clientHeight + 1
        ) {
          return el;
        }
      } else {
        const ox = style.overflowX;
        if (
          (ox === 'auto' || ox === 'scroll') &&
          el.scrollWidth > el.clientWidth + 1
        ) {
          return el;
        }
      }
    }
    el = el.parentElement;
  }
  return null;
}

function handleLockedTouchStart(e: TouchEvent): void {
  if (e.touches.length !== 1) return;
  lastTouchX = e.touches[0].clientX;
  lastTouchY = e.touches[0].clientY;
}

function handleLockedTouchMove(e: TouchEvent): void {
  if (e.touches.length !== 1) return;
  if (e.target instanceof HTMLInputElement && e.target.type === 'range') {
    return;
  }

  const touch = e.touches[0];
  const dx = touch.clientX - lastTouchX;
  const dy = touch.clientY - lastTouchY;
  lastTouchX = touch.clientX;
  lastTouchY = touch.clientY;

  // Preserve native horizontal swiping inside overlays (e.g. ProductModal gallery, SizeGuide wide table)
  if (Math.abs(dx) > Math.abs(dy)) {
    const horizontalScroller = findScrollableAncestor(e.target, 'x');
    if (horizontalScroller) {
      return;
    }
  }

  // Allow vertical scrolling ONLY inside an actually scrollable overlay container,
  // and block boundary chaining at top/bottom so iOS Safari & Instagram WKWebView never scroll the background page.
  const verticalScroller = findScrollableAncestor(e.target, 'y');
  if (!verticalScroller) {
    if (e.cancelable) {
      e.preventDefault();
    }
    return;
  }

  const atTop = verticalScroller.scrollTop <= 0;
  const atBottom =
    verticalScroller.scrollTop + verticalScroller.clientHeight >=
    verticalScroller.scrollHeight - 1;

  if ((dy > 0 && atTop) || (dy < 0 && atBottom)) {
    if (e.cancelable) {
      e.preventDefault();
    }
  }
}

function handleLockedWheel(e: WheelEvent): void {
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
    if (findScrollableAncestor(e.target, 'x')) {
      return;
    }
  }

  const verticalScroller = findScrollableAncestor(e.target, 'y');
  if (!verticalScroller) {
    if (e.cancelable) {
      e.preventDefault();
    }
    return;
  }

  const atTop = verticalScroller.scrollTop <= 0;
  const atBottom =
    verticalScroller.scrollTop + verticalScroller.clientHeight >=
    verticalScroller.scrollHeight - 1;

  if ((e.deltaY < 0 && atTop) || (e.deltaY > 0 && atBottom)) {
    if (e.cancelable) {
      e.preventDefault();
    }
  }
}

export function acquireBodyScrollLock(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => {};
  }
  if (activeLocks === 0) {
    const iosTouch = isIosTouchDevice();
    lockedWithHtmlOverflow = !iosTouch;
    lockedWithWheelGuard = iosTouch;

    if (lockedWithHtmlOverflow) {
      const html = document.documentElement;
      const body = document.body;
      const scrollbarWidth = Math.max(0, window.innerWidth - html.clientWidth);

      savedHtmlOverflowY = html.style.overflowY;
      savedHtmlOverscrollY = html.style.overscrollBehaviorY;
      savedBodyPaddingRight = body.style.paddingRight;

      html.style.overflowY = 'hidden';
      html.style.overscrollBehaviorY = 'none';
      if (scrollbarWidth > 0) {
        const computedPad =
          parseFloat(window.getComputedStyle(body).paddingRight || '0') || 0;
        body.style.paddingRight = `${computedPad + scrollbarWidth}px`;
      }
    }

    document.addEventListener('touchstart', handleLockedTouchStart, {
      passive: true,
    });
    document.addEventListener('touchmove', handleLockedTouchMove, {
      passive: false,
    });
    if (lockedWithWheelGuard) {
      document.addEventListener('wheel', handleLockedWheel, {
        passive: false,
      });
    }
  }
  activeLocks += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeLocks = Math.max(0, activeLocks - 1);
    if (activeLocks === 0 && typeof document !== 'undefined') {
      if (lockedWithHtmlOverflow) {
        const html = document.documentElement;
        const body = document.body;
        html.style.overflowY = savedHtmlOverflowY;
        html.style.overscrollBehaviorY = savedHtmlOverscrollY;
        body.style.paddingRight = savedBodyPaddingRight;
        lockedWithHtmlOverflow = false;
      }
      document.removeEventListener('touchstart', handleLockedTouchStart);
      document.removeEventListener('touchmove', handleLockedTouchMove);
      if (lockedWithWheelGuard) {
        document.removeEventListener('wheel', handleLockedWheel);
        lockedWithWheelGuard = false;
      }
    }
  };
}

export function useBodyScrollLock(isLocked: boolean): void {
  useEffect(() => {
    if (!isLocked) return;
    return acquireBodyScrollLock();
  }, [isLocked]);
}
