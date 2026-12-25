import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';

export interface FloatingDockItem {
  id: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  onClick: () => void;
}

interface FloatingGlassDockProps {
  items: readonly FloatingDockItem[];
  ariaLabel?: string;
}

interface LensMetrics {
  left: number;
  width: number;
}

export function FloatingGlassDock({
  items,
  ariaLabel = 'التنقل السفلي للجوال',
}: FloatingGlassDockProps) {
  const navRef = useRef<HTMLElement | null>(null);
  const lensRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.active)
  );

  // React state only updates when the hovered/selected tab index changes (not per pixel)
  const [dragging, setDragging] = useState(false);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [metricsReady, setMetricsReady] = useState(false);

  // Physics refs for 60fps zero-rerender pointer tracking
  const dragStateRef = useRef<{
    pointerId: number | null;
    startX: number;
    lastX: number;
    lastTime: number;
    lensLeft: number;
    lensWidth: number;
    moved: boolean;
    hoveredIdx: number;
    velocity: number;
  }>({
    pointerId: null,
    startX: 0,
    lastX: 0,
    lastTime: 0,
    lensLeft: 0,
    lensWidth: 0,
    moved: false,
    hoveredIdx: activeIndex,
    velocity: 0,
  });

  const rafRef = useRef<number | null>(null);

  const measureSlot = useCallback((index: number): LensMetrics | null => {
    const nav = navRef.current;
    const btn = btnRefs.current[index];
    if (!nav || !btn) return null;
    const navRect = nav.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    return {
      left: btnRect.left - navRect.left,
      width: btnRect.width,
    };
  }, []);

  const applyLensTransform = useCallback(
    (left: number, width: number, scaleX = 1, scaleY = 1, sheenShiftPx = 0) => {
      const lens = lensRef.current;
      if (lens) {
        lens.style.width = `${width}px`;
        lens.style.transform = `translate3d(${left}px, 0, 0) scale(${scaleX}, ${scaleY})`;
      }
      const sheen = sheenRef.current;
      if (sheen) {
        sheen.style.transform = `translate3d(${sheenShiftPx}px, 0, 0)`;
      }
    },
    []
  );

  // Position the liquid lens on the active tab on mount, tab change, and viewport resize
  const syncToIndex = useCallback(
    (index: number, instant = false) => {
      const slot = measureSlot(index);
      const lens = lensRef.current;
      if (!slot || !lens) return;
      lens.style.transition = instant
        ? 'none'
        : 'transform 460ms cubic-bezier(0.22, 1.28, 0.36, 1), width 320ms cubic-bezier(0.22, 1.2, 0.36, 1), box-shadow 260ms ease';
      if (sheenRef.current) {
        sheenRef.current.style.transition = instant
          ? 'none'
          : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)';
      }
      applyLensTransform(slot.left, slot.width, 1, 1, 0);
      dragStateRef.current.lensLeft = slot.left;
      dragStateRef.current.lensWidth = slot.width;
      if (!metricsReady) setMetricsReady(true);
    },
    [applyLensTransform, measureSlot, metricsReady]
  );

  useLayoutEffect(() => {
    if (dragging) return;
    syncToIndex(activeIndex, !metricsReady);
  }, [activeIndex, dragging, metricsReady, syncToIndex]);

  useEffect(() => {
    const handleResize = () => {
      if (dragStateRef.current.pointerId === null) {
        syncToIndex(activeIndex, true);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [activeIndex, syncToIndex]);

  const findNearestIndex = useCallback((centerX: number): number => {
    const nav = navRef.current;
    if (!nav) return activeIndex;
    const navRect = nav.getBoundingClientRect();
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < items.length; i++) {
      const btn = btnRefs.current[i];
      if (!btn) continue;
      const r = btn.getBoundingClientRect();
      const btnCenter = r.left - navRect.left + r.width / 2;
      const dist = Math.abs(centerX - btnCenter);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return bestIdx;
  }, [activeIndex, items.length]);

  const getBounds = useCallback(() => {
    const nav = navRef.current;
    if (!nav) return { minLeft: 0, maxLeft: 0, slotWidth: 68 };
    const navRect = nav.getBoundingClientRect();
    const firstBtn = btnRefs.current[0];
    const lastBtn = btnRefs.current[items.length - 1];
    if (!firstBtn || !lastBtn) {
      return { minLeft: 6, maxLeft: navRect.width - 74, slotWidth: 68 };
    }
    const r0 = firstBtn.getBoundingClientRect();
    const rN = lastBtn.getBoundingClientRect();
    const minLeft = Math.min(r0.left, rN.left) - navRect.left;
    const maxLeft = Math.max(r0.left, rN.left) - navRect.left;
    return {
      minLeft,
      maxLeft,
      slotWidth: r0.width,
    };
  }, [items.length]);

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const nav = navRef.current;
    if (!nav) return;

    const navRect = nav.getBoundingClientRect();
    const localX = e.clientX - navRect.left;
    const { minLeft, maxLeft, slotWidth } = getBounds();
    const startIdx = findNearestIndex(localX);
    const slot = measureSlot(startIdx) ?? { left: minLeft, width: slotWidth };

    // Capture pointer so finger can slide anywhere along (or slightly outside) the pill
    try {
      nav.setPointerCapture(e.pointerId);
    } catch {
      // Ignore environments that restrict pointer capture
    }

    const clampedStartLeft = Math.max(minLeft, Math.min(maxLeft, slot.left));

    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      lastTime: performance.now(),
      lensLeft: clampedStartLeft,
      lensWidth: slot.width,
      moved: false,
      hoveredIdx: startIdx,
      velocity: 0,
    };

    setDragging(true);
    setPreviewIndex(startIdx);

    const lens = lensRef.current;
    if (lens) {
      lens.style.transition =
        'transform 180ms cubic-bezier(0.22, 1.4, 0.36, 1), width 180ms ease, box-shadow 180ms ease';
    }
    applyLensTransform(clampedStartLeft, slot.width, 1.07, 1.06, 0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const state = dragStateRef.current;
    if (state.pointerId !== e.pointerId) return;
    const nav = navRef.current;
    if (!nav) return;

    const now = performance.now();
    const dt = Math.max(1, now - state.lastTime);
    const dx = e.clientX - state.lastX;
    const totalDx = Math.abs(e.clientX - state.startX);
    if (totalDx > 5) {
      state.moved = true;
    }

    const instantVel = dx / dt; // px / ms
    state.velocity = state.velocity * 0.65 + instantVel * 0.35;
    state.lastX = e.clientX;
    state.lastTime = now;

    const navRect = nav.getBoundingClientRect();
    const { minLeft, maxLeft, slotWidth } = getBounds();
    const pointerLocalX = e.clientX - navRect.left;
    const targetLeft = pointerLocalX - slotWidth / 2;

    // Soft elastic rubber-band resistance at pill ends
    let clampedLeft = targetLeft;
    if (targetLeft < minLeft) {
      clampedLeft = minLeft - (minLeft - targetLeft) * 0.16;
    } else if (targetLeft > maxLeft) {
      clampedLeft = maxLeft + (targetLeft - maxLeft) * 0.16;
    }

    state.lensLeft = clampedLeft;
    state.lensWidth = slotWidth;

    const speed = Math.min(1.6, Math.abs(state.velocity));
    const scaleX = 1.07 + speed * 0.11; // Liquid horizontal stretch
    const scaleY = 1.06 - speed * 0.06; // Gentle vertical squash
    const sheenShift = Math.max(-14, Math.min(14, -state.velocity * 12));

    const nearest = findNearestIndex(clampedLeft + slotWidth / 2);
    if (nearest !== state.hoveredIdx) {
      state.hoveredIdx = nearest;
      setPreviewIndex(nearest);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(8);
      }
    }

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const lens = lensRef.current;
      if (lens) {
        lens.style.transition = 'none';
      }
      if (sheenRef.current) {
        sheenRef.current.style.transition = 'none';
      }
      applyLensTransform(clampedLeft, slotWidth, scaleX, scaleY, sheenShift);
    });
  };

  const finishDrag = (e: React.PointerEvent<HTMLElement>, cancelled: boolean) => {
    const state = dragStateRef.current;
    if (state.pointerId !== e.pointerId) return;

    const nav = navRef.current;
    if (nav) {
      try {
        if (nav.hasPointerCapture(e.pointerId)) {
          nav.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const targetIdx = state.hoveredIdx;
    dragStateRef.current.pointerId = null;
    setDragging(false);
    setPreviewIndex(null);

    if (cancelled) {
      syncToIndex(activeIndex, false);
      return;
    }

    syncToIndex(targetIdx, false);
    const chosen = items[targetIdx];
    if (chosen) {
      chosen.onClick();
    }
  };

  const highlightedIndex = dragging && previewIndex !== null ? previewIndex : activeIndex;

  return (
    <div className="md:hidden fixed bottom-3 left-3 right-3 z-40 pointer-events-none pb-[env(safe-area-inset-bottom)]">
      <nav
        ref={navRef}
        aria-label={ariaLabel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishDrag(e, false)}
        onPointerCancel={(e) => finishDrag(e, true)}
        className="b2-floating-dock pointer-events-auto relative max-w-[440px] mx-auto rounded-full px-1.5 py-1.5 grid grid-cols-5 items-center select-none touch-none"
      >
        {/* Sliding Interactive Liquid Glass Droplet */}
        <div
          ref={lensRef}
          aria-hidden="true"
          data-testid="dock-liquid-lens"
          className={`b2-floating-dock-lens pointer-events-none absolute top-1.5 bottom-1.5 left-0 rounded-full z-0 will-change-transform ${
            dragging ? 'b2-floating-dock-lens-active' : ''
          } ${metricsReady ? 'opacity-100' : 'opacity-0'}`}
        >
          {/* Top crisp emerald indicator bar that rides along with the liquid droplet */}
          <span className="absolute -top-[5px] left-1/2 -translate-x-1/2 w-8 h-[3px] rounded-full bg-[#009960] shadow-[0_0_8px_rgba(0,153,96,0.55)]" />
          {/* Internal moving caustic glass highlight */}
          <div className="absolute inset-0 rounded-full overflow-hidden">
            <div
              ref={sheenRef}
              className="absolute -inset-x-4 top-0 h-3/5 bg-gradient-to-b from-white/90 via-white/35 to-transparent rounded-full blur-[1px]"
            />
            <div className="absolute inset-x-3 bottom-1 h-2 bg-emerald-400/20 blur-[4px] rounded-full" />
          </div>
        </div>

        {/* 5 Accessible Tab Buttons sitting cleanly above the liquid droplet */}
        {items.map((item, idx) => {
          const Icon = item.icon;
          const isLit = idx === highlightedIndex;
          return (
            <button
              key={item.id}
              ref={(el) => {
                btnRefs.current[idx] = el;
              }}
              type="button"
              aria-current={item.active ? 'page' : undefined}
              onClick={(e) => {
                // Pointer flow handles clicks smoothly; keyboard activation (detail === 0) triggers directly
                if (e.detail === 0) {
                  item.onClick();
                  syncToIndex(idx, false);
                }
              }}
              className={`relative z-10 min-h-[54px] rounded-full flex flex-col items-center justify-center gap-0.5 px-1 transition-all duration-150 ${
                isLit
                  ? 'text-[#009960] scale-[1.06]'
                  : 'text-[#4f5d6b] scale-100'
              }`}
            >
              <Icon
                className={`w-[22px] h-[22px] transition-all duration-150 ${
                  isLit ? 'stroke-[2.3]' : 'stroke-[1.75]'
                }`}
              />
              <span
                className={`text-[10.5px] leading-tight whitespace-nowrap transition-all duration-150 ${
                  isLit ? 'font-bold' : 'font-semibold'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
