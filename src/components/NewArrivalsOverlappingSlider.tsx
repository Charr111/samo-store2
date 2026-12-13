import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  animate,
  motion,
  MotionValue,
  PanInfo,
  useMotionValue,
  useTransform,
} from 'motion/react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { ProductItem } from '../types/samo';
import { getEffectiveProductPrice } from '../utils/catalogLogic';
import { ProductImage } from './ProductImage';

export interface NewArrivalsOverlappingSliderProps {
  products: ProductItem[];
  departmentKey: 'women' | 'kids';
  onSelectProduct: (product: ProductItem) => void;
  onViewAll?: () => void;
}

interface OverlappingCardProps {
  index: number;
  step: number;
  cardWidth: number;
  x: MotionValue<number>;
  product: ProductItem;
  eager: boolean;
  suppressClickUntilRef: React.MutableRefObject<number>;
  onSelectProduct: (product: ProductItem) => void;
}

const OverlappingCard: React.FC<OverlappingCardProps> = React.memo(
  ({
    index,
    step,
    cardWidth,
    x,
    product,
    eager,
    suppressClickUntilRef,
    onSelectProduct,
  }) => {
    const cardX = useTransform(x, (latestX) => {
      const naturalX = index * step + latestX;
      if (naturalX >= 0) return naturalX;
      return Math.max(-26, naturalX * 0.14);
    });

    const cardScale = useTransform(x, (latestX) => {
      const naturalX = index * step + latestX;
      if (naturalX >= 0) return 1;
      const leftSteps = -naturalX / Math.max(1, step);
      return Math.max(0.9, 1 - Math.min(1.2, leftSteps) * 0.075);
    });

    const cardOpacity = useTransform(x, (latestX) => {
      const naturalX = index * step + latestX;
      if (naturalX >= 0) return 1;
      const leftSteps = -naturalX / Math.max(1, step);
      return leftSteps <= 0.65
        ? 1
        : Math.max(0, 1 - (leftSteps - 0.65) * 0.95);
    });

    const pricing = getEffectiveProductPrice(product);

    const handleCardClick = () => {
      if (Date.now() < suppressClickUntilRef.current) return;
      onSelectProduct(product);
    };

    return (
      <motion.article
        onClick={handleCardClick}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: cardWidth,
          zIndex: index + 1,
          x: cardX,
          scale: cardScale,
          opacity: cardOpacity,
          willChange: 'transform, opacity',
        }}
        className="rounded-[8px] bg-[#F3F3F4] border border-zinc-200/80 overflow-hidden shadow-[0_2px_12px_rgba(9,9,11,0.05)] flex flex-col h-full group cursor-pointer"
      >
        <div className="aspect-[4/5] w-full relative overflow-hidden bg-[#EFEFEF]">
          <ProductImage
            src={product.imageUrl}
            alt={product.name}
            category={product.category}
            styleType={product.style}
            eager={eager}
            className="h-full w-full pointer-events-none"
          />
          {!product.inStock ? (
            <span className="absolute top-2.5 left-2.5 z-10 bg-zinc-950/90 text-white font-mono-tabular text-[9px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-[4px] pointer-events-none">
              SOLD OUT
            </span>
          ) : pricing.hasDiscount && pricing.discountBadge ? (
            <span className="absolute top-2.5 left-2.5 z-10 bg-zinc-950/90 text-white font-mono-tabular text-[9px] uppercase tracking-[0.1em] px-2 py-0.5 rounded-[4px] pointer-events-none">
              {pricing.discountBadge}
            </span>
          ) : null}
        </div>

        <div className="bg-white px-3 py-2.5 flex items-center justify-between gap-2.5 border-t border-zinc-100 h-[62px]">
          <div className="min-w-0 flex-1 text-left">
            <h3 className="font-mono-tabular text-[11px] font-medium tracking-[0.06em] uppercase text-zinc-950 truncate">
              {product.name}
            </h3>
            <div className="mt-0.5 flex items-baseline gap-1.5 font-mono-tabular">
              <span
                className={
                  pricing.hasDiscount
                    ? 'text-[11px] font-bold text-zinc-950'
                    : 'text-[11.5px] font-medium text-zinc-700'
                }
              >
                ${pricing.effectivePrice.toLocaleString()}
              </span>
              {pricing.hasDiscount && (
                <span className="text-[13.5px] font-bold text-zinc-950 line-through decoration-zinc-950">
                  ${pricing.originalPrice.toLocaleString()}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (Date.now() < suppressClickUntilRef.current) return;
              onSelectProduct(product);
            }}
            aria-label={`Quick view ${product.name}`}
            className="relative shrink-0 w-8 h-8 rounded-full bg-zinc-950 text-white hover:bg-zinc-800 active:scale-95 transition-[background-color,transform] duration-150 flex items-center justify-center cursor-pointer after:content-[''] after:absolute after:-inset-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </motion.article>
    );
  }
);

export const NewArrivalsOverlappingSlider: React.FC<
  NewArrivalsOverlappingSliderProps
> = ({ products, departmentKey, onSelectProduct, onViewAll }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const wheelSnapTimerRef = useRef<number | null>(null);
  const wheelGestureStartXRef = useRef<number | null>(null);
  const wheelAxisLockRef = useRef<'x' | 'y' | null>(null);
  const wheelAxisResetTimerRef = useRef<number | null>(null);
  const dragStartXRef = useRef<number>(0);
  const dragDistanceRef = useRef<number>(0);
  const suppressClickUntilRef = useRef<number>(0);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const didDragRef = useRef<boolean>(false);
  const animControlsRef = useRef<ReturnType<typeof animate> | null>(null);

  const clearWheelSnapTimer = () => {
    if (wheelSnapTimerRef.current !== null) {
      window.clearTimeout(wheelSnapTimerRef.current);
      wheelSnapTimerRef.current = null;
    }
    if (wheelAxisResetTimerRef.current !== null) {
      window.clearTimeout(wheelAxisResetTimerRef.current);
      wheelAxisResetTimerRef.current = null;
    }
    wheelGestureStartXRef.current = null;
    wheelAxisLockRef.current = null;
  };

  const stopAnimation = () => {
    if (animControlsRef.current) {
      animControlsRef.current.stop();
      animControlsRef.current = null;
    }
  };

  const [containerWidth, setContainerWidth] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      return Math.min(1376, Math.max(320, window.innerWidth - 32));
    }
    return 1200;
  });

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function'
    ) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  const [activeIndex, setActiveIndex] = useState<number>(0);
  const x = useMotionValue(0);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setReducedMotion(mql.matches);
    syncMotion();
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', syncMotion);
      return () => mql.removeEventListener('change', syncMotion);
    }
    mql.addListener(syncMotion);
    return () => mql.removeListener(syncMotion);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const nextWidth = el.clientWidth;
      if (nextWidth > 0) {
        setContainerWidth(nextWidth);
      }
    };

    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        updateWidth();
      });
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateWidth, { passive: true });
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  const layout = useMemo(() => {
    if (containerWidth < 640) {
      const visibleCards = 1;
      const gap = 14;
      const cardWidth = Math.max(
        220,
        Math.min(296, Math.round(containerWidth * 0.78))
      );
      const step = cardWidth + gap;
      const cardHeight = Math.round(cardWidth * 1.25) + 62;
      return { visibleCards, gap, cardWidth, step, cardHeight };
    }
    if (containerWidth < 1024) {
      const visibleCards = 2;
      const gap = 16;
      const cardWidth = Math.max(
        240,
        Math.round((containerWidth - gap * 2) / 2.35)
      );
      const step = cardWidth + gap;
      const cardHeight = Math.round(cardWidth * 1.25) + 62;
      return { visibleCards, gap, cardWidth, step, cardHeight };
    }
    const visibleCards = 4;
    const gap = 16;
    const cardWidth = Math.max(220, Math.round((containerWidth - gap * 3) / 4));
    const step = cardWidth + gap;
    const cardHeight = Math.round(cardWidth * 1.25) + 62;
    return { visibleCards, gap, cardWidth, step, cardHeight };
  }, [containerWidth]);

  const maxIndex = Math.max(0, products.length - layout.visibleCards);
  const maxOffset = maxIndex * layout.step;

  useEffect(() => {
    clearWheelSnapTimer();
    stopAnimation();
    setActiveIndex(0);
    x.set(0);
  }, [departmentKey, x]);

  useEffect(() => {
    stopAnimation();
    const clampedIndex = Math.min(activeIndex, maxIndex);
    if (clampedIndex !== activeIndex) {
      setActiveIndex(clampedIndex);
    }
    x.set(-clampedIndex * layout.step);
  }, [layout.step, maxIndex]);

  useEffect(() => {
    return () => {
      clearWheelSnapTimer();
      stopAnimation();
    };
  }, []);

  const animateToIndex = (targetIdx: number) => {
    stopAnimation();
    const clamped = Math.max(0, Math.min(maxIndex, targetIdx));
    setActiveIndex(clamped);
    const targetX = -clamped * layout.step;
    if (reducedMotion) {
      x.set(targetX);
      return;
    }
    animControlsRef.current = animate(x, targetX, {
      type: 'spring',
      stiffness: 320,
      damping: 34,
      mass: 0.85,
      onComplete: () => {
        animControlsRef.current = null;
      },
    });
  };

  const snapToNearestIfUnaligned = () => {
    const step = Math.max(1, layout.step);
    const currentX = x.get();
    const nearestIdx = Math.max(
      0,
      Math.min(maxIndex, Math.round(-currentX / step))
    );
    const alignedX = -nearestIdx * step;
    if (Math.abs(currentX - alignedX) > 1) {
      animateToIndex(nearestIdx);
    }
  };

  const handlePanStart = () => {
    clearWheelSnapTimer();
    stopAnimation();
    dragStartXRef.current = x.get();
    dragDistanceRef.current = 0;
  };

  const handlePan = (_e: PointerEvent, info: PanInfo) => {
    dragDistanceRef.current += Math.abs(info.delta.x);
    if (dragDistanceRef.current > 4 || Math.abs(info.offset.x) > 4) {
      didDragRef.current = true;
      suppressClickUntilRef.current = Date.now() + 350;
    }
    const rawNextX = dragStartXRef.current + info.offset.x;
    let clampedX = rawNextX;
    if (rawNextX > 0) {
      clampedX = Math.min(40, rawNextX * 0.25);
    } else if (rawNextX < -maxOffset) {
      const over = rawNextX + maxOffset;
      clampedX = Math.max(-maxOffset - 40, -maxOffset + over * 0.25);
    }
    x.set(clampedX);

    const approxIndex = Math.max(
      0,
      Math.min(maxIndex, Math.round(-clampedX / Math.max(1, layout.step)))
    );
    if (approxIndex !== activeIndex) {
      setActiveIndex(approxIndex);
    }
  };

  const handlePanEnd = (_e: PointerEvent, info: PanInfo) => {
    if (dragDistanceRef.current > 4 || Math.abs(info.offset.x) > 4) {
      didDragRef.current = true;
      suppressClickUntilRef.current = Date.now() + 350;
    }
    const velocityShift = Math.max(
      -layout.step * 2,
      Math.min(layout.step * 2, info.velocity.x * 0.14)
    );
    const projectedX = x.get() + velocityShift;
    const rawIndex = Math.round(-projectedX / Math.max(1, layout.step));
    const nextIndex = Math.max(0, Math.min(maxIndex, rawIndex));
    animateToIndex(nextIndex);
  };

  const windowStart = Math.max(0, activeIndex - 2);
  const windowEnd = Math.min(products.length - 1, activeIndex + 6);
  const visibleSlice = useMemo(() => {
    if (products.length === 0) return [];
    const items: Array<{ product: ProductItem; index: number }> = [];
    for (let i = windowStart; i <= windowEnd; i++) {
      if (products[i]) {
        items.push({ product: products[i], index: i });
      }
    }
    return items;
  }, [products, windowStart, windowEnd]);

  const latestWheelStateRef = useRef({
    step: layout.step,
    maxIndex,
    maxOffset,
    animateToIndex,
  });
  latestWheelStateRef.current = {
    step: layout.step,
    maxIndex,
    maxOffset,
    animateToIndex,
  };

  const hasProducts = products.length > 0;

  useEffect(() => {
    const el = stageRef.current;
    if (!el || !hasProducts) return;

    const handleWheel = (e: WheelEvent) => {
      const absX = Math.abs(e.deltaX);
      const absY = Math.abs(e.deltaY);
      const isShiftHorizontal = e.shiftKey && absY > 0;

      if (wheelAxisResetTimerRef.current !== null) {
        window.clearTimeout(wheelAxisResetTimerRef.current);
      }
      wheelAxisResetTimerRef.current = window.setTimeout(() => {
        wheelAxisLockRef.current = null;
        wheelAxisResetTimerRef.current = null;
      }, 220);

      if (wheelAxisLockRef.current === null) {
        if (isShiftHorizontal || (absX > 0 && absX >= absY)) {
          wheelAxisLockRef.current = 'x';
        } else if (absY > absX && absY > 0) {
          wheelAxisLockRef.current = 'y';
        }
      }

      if (wheelAxisLockRef.current !== 'x') return;

      // Always preventDefault on frame #1 of a horizontal gesture so macOS Safari NEVER triggers page Back/Forward swipe navigation
      e.preventDefault();
      stopAnimation();
      if (wheelSnapTimerRef.current !== null) {
        window.clearTimeout(wheelSnapTimerRef.current);
        wheelSnapTimerRef.current = null;
      }

      const {
        step,
        maxIndex: currentMaxIndex,
        maxOffset: currentMaxOffset,
      } = latestWheelStateRef.current;

      if (currentMaxOffset <= 0) return;

      if (wheelGestureStartXRef.current === null) {
        wheelGestureStartXRef.current = x.get();
      }

      const rawDelta = isShiftHorizontal ? e.deltaY : e.deltaX;
      const delta = rawDelta * 1.15;
      const rawNextX = x.get() - delta;

      let clampedX = rawNextX;
      if (rawNextX > 0) {
        clampedX = Math.min(36, rawNextX * 0.22);
      } else if (rawNextX < -currentMaxOffset) {
        const over = rawNextX + currentMaxOffset;
        clampedX = Math.max(
          -currentMaxOffset - 36,
          -currentMaxOffset + over * 0.22
        );
      }

      x.set(clampedX);

      const safeStep = Math.max(1, step);
      const approxIndex = Math.max(
        0,
        Math.min(currentMaxIndex, Math.round(-clampedX / safeStep))
      );
      setActiveIndex((prev) => (prev === approxIndex ? prev : approxIndex));

      wheelSnapTimerRef.current = window.setTimeout(() => {
        wheelSnapTimerRef.current = null;
        const latest = latestWheelStateRef.current;
        const s = Math.max(1, latest.step);
        const startX = wheelGestureStartXRef.current;
        wheelGestureStartXRef.current = null;
        const currentX = x.get();

        let targetIdx = Math.round(-currentX / s);
        if (startX !== null) {
          const startIdx = Math.round(-startX / s);
          const moved = currentX - startX;
          if (targetIdx === startIdx && Math.abs(moved) > 45) {
            targetIdx = moved < 0 ? startIdx + 1 : startIdx - 1;
          }
        }

        const clampedIdx = Math.max(0, Math.min(latest.maxIndex, targetIdx));
        latest.animateToIndex(clampedIdx);
      }, 120);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [hasProducts, x]);

  if (!hasProducts) {
    return null;
  }

  const progressScale =
    maxIndex > 0
      ? Math.max(0.15, Math.min(1, (activeIndex + 1) / (maxIndex + 1)))
      : 1;

  return (
    <div ref={containerRef} className="relative z-0 isolate w-full overscroll-x-contain">
      <motion.div
        ref={stageRef}
        onPointerDown={(e) => {
          pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
          didDragRef.current = false;
        }}
        onPointerMove={(e) => {
          if (!pointerDownPosRef.current) return;
          if (
            Math.abs(e.clientX - pointerDownPosRef.current.x) > 4 ||
            Math.abs(e.clientY - pointerDownPosRef.current.y) > 4
          ) {
            didDragRef.current = true;
            suppressClickUntilRef.current = Date.now() + 350;
          }
        }}
        onPointerUp={() => {
          pointerDownPosRef.current = null;
          window.requestAnimationFrame(() => {
            if (!animControlsRef.current) {
              snapToNearestIfUnaligned();
            }
          });
        }}
        onPointerCancel={() => {
          pointerDownPosRef.current = null;
          snapToNearestIfUnaligned();
        }}
        onClickCapture={(e) => {
          if (
            didDragRef.current ||
            Date.now() < suppressClickUntilRef.current
          ) {
            e.preventDefault();
            e.stopPropagation();
            didDragRef.current = false;
          }
        }}
        onPanStart={handlePanStart}
        onPan={handlePan}
        onPanEnd={handlePanEnd}
        style={{ height: layout.cardHeight }}
        className="relative isolate w-full overflow-hidden touch-pan-y overscroll-x-contain select-none cursor-grab active:cursor-grabbing"
      >
        {visibleSlice.map(({ product, index }) => (
          <OverlappingCard
            key={product.id}
            index={index}
            step={layout.step}
            cardWidth={layout.cardWidth}
            x={x}
            product={product}
            eager={
              index >= activeIndex &&
              index <= activeIndex + layout.visibleCards + 1
            }
            suppressClickUntilRef={suppressClickUntilRef}
            onSelectProduct={onSelectProduct}
          />
        ))}
      </motion.div>

      <div className="mt-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={activeIndex <= 0}
            onClick={() => animateToIndex(activeIndex - 1)}
            aria-label="Previous New Arrivals"
            className="w-11 h-11 rounded-full border border-zinc-300 bg-white text-zinc-950 hover:bg-zinc-950 hover:text-white disabled:opacity-30 disabled:hover:bg-white disabled:hover:text-zinc-950 transition-colors flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={activeIndex >= maxIndex}
            onClick={() => animateToIndex(activeIndex + 1)}
            aria-label="Next New Arrivals"
            className="w-11 h-11 rounded-full border border-zinc-300 bg-white text-zinc-950 hover:bg-zinc-950 hover:text-white disabled:opacity-30 disabled:hover:bg-white disabled:hover:text-zinc-950 transition-colors flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="hidden sm:block">
          <div className="w-36 md:w-48 h-[2px] bg-zinc-200 relative overflow-hidden">
            <div
              className="h-full w-full bg-zinc-950 origin-left transition-transform duration-150 will-change-transform"
              style={{
                transform: `scaleX(${progressScale.toFixed(4)})`,
              }}
            />
          </div>
        </div>

        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="relative font-mono-tabular text-[11px] sm:text-xs font-medium tracking-[0.14em] uppercase text-zinc-950 hover:opacity-65 transition-opacity cursor-pointer after:content-[''] after:absolute after:-inset-2.5"
          >
            VIEW ALL
          </button>
        )}
      </div>
    </div>
  );
};
