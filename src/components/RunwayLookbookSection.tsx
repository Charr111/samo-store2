import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Share2,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  RunwayLook,
  RunwayMotionStyle,
  RunwayProductPin,
  RunwaySectionConfig,
  SamoProductItem,
} from '../types/runway';
import { getEffectiveProductPrice } from '../utils/catalogLogic';
import { useBodyScrollLock } from '../utils/scrollLock';

export interface RunwayLookbookSectionProps {
  config: RunwaySectionConfig;
  products: SamoProductItem[];
  /** Optional override for sandbox previewing specific styles */
  forceViewportMode?: 'auto' | 'desktop' | 'mobile';
  /** Optional external jump trigger (e.g. "Styled in The Runway ->" from ProductModal) */
  externalFocusRequest?: { lookId: string; nonce: number } | null;
  /** Optional base path for shared deep-links (e.g. '/home' on live SAMO) */
  shareBasePath?: string;
  onAddToBag: (
    product: SamoProductItem,
    size: string,
    color?: string,
    colorImage?: string
  ) => void;
  onAddFullLook?: (
    items: Array<{
      product: SamoProductItem;
      size: string;
      color?: string;
      colorImage?: string;
    }>
  ) => void;
  onOpenProductModal?: (product: SamoProductItem) => void;
}

interface NormalizedColorOption {
  name: string;
  hex?: string;
  imageUrl: string;
  sizes: string[];
  sizeQuantities?: Record<string, number>;
}

function getColorOptions(product: SamoProductItem): NormalizedColorOption[] {
  if (
    (product.hasColors || (Array.isArray(product.colorVariants) && product.colorVariants.length > 0)) &&
    Array.isArray(product.colorVariants) &&
    product.colorVariants.length > 0
  ) {
    return product.colorVariants.map((v) => ({
      name: v.colorName,
      hex: v.colorHex,
      imageUrl: v.imageUrl || product.imageUrl,
      sizes: Array.isArray(v.sizes) && v.sizes.length > 0 ? v.sizes : product.sizes,
      sizeQuantities: v.sizeQuantities,
    }));
  }
  if (Array.isArray(product.colors) && product.colors.length > 0) {
    return product.colors.map((c) => ({
      name: c,
      imageUrl: product.imageUrl,
      sizes: product.sizes,
      sizeQuantities: product.sizeQuantities,
    }));
  }
  return [];
}

function getMatchedColorOption(
  product: SamoProductItem,
  colorName?: string
): NormalizedColorOption | undefined {
  const options = getColorOptions(product);
  if (options.length === 0) return undefined;
  if (colorName) {
    const lower = colorName.trim().toLowerCase();
    const match = options.find((o) => o.name.trim().toLowerCase() === lower);
    if (match) return match;
  }
  return options[0];
}

function getSizeAvailableQty(
  product: SamoProductItem,
  size: string,
  colorName?: string
): number {
  if (!product.inStock) return 0;
  const variant = getMatchedColorOption(product, colorName);
  const qtyMap =
    variant?.sizeQuantities && Object.keys(variant.sizeQuantities).length > 0
      ? variant.sizeQuantities
      : product.sizeQuantities;
  if (qtyMap && Object.keys(qtyMap).length > 0) {
    if (size in qtyMap) {
      return Math.max(0, Number(qtyMap[size]) || 0);
    }
    const lowerKey = Object.keys(qtyMap).find(
      (k) => k.trim().toLowerCase() === size.trim().toLowerCase()
    );
    if (lowerKey) {
      return Math.max(0, Number(qtyMap[lowerKey]) || 0);
    }
  }
  return 5;
}

function getActiveSizes(product: SamoProductItem, colorName?: string): string[] {
  const variant = getMatchedColorOption(product, colorName);
  if (variant && variant.sizes.length > 0) return variant.sizes;
  return product.sizes.length > 0 ? product.sizes : ['One Size'];
}

function getFirstAvailableSize(product: SamoProductItem, colorName?: string): string {
  const sizes = getActiveSizes(product, colorName);
  const inStockSize = sizes.find((sz) => getSizeAvailableQty(product, sz, colorName) > 0);
  return inStockSize || sizes[0] || 'One Size';
}

function getDefaultColorName(product: SamoProductItem): string | undefined {
  const options = getColorOptions(product);
  if (options.length === 0) return undefined;
  const inStockOption = options.find((opt) =>
    opt.sizes.some((sz) => getSizeAvailableQty(product, sz, opt.name) > 0)
  );
  return (inStockOption || options[0]).name;
}

function getActiveProductImage(product: SamoProductItem, colorName?: string): string {
  const variant = getMatchedColorOption(product, colorName);
  return variant?.imageUrl || product.imageUrl;
}

function hasAnyAvailableStock(product: SamoProductItem): boolean {
  if (!product.inStock) return false;
  if (product.isFullSet) return true;
  const options = getColorOptions(product);
  if (options.length > 0) {
    return options.some((opt) =>
      opt.sizes.some((sz) => getSizeAvailableQty(product, sz, opt.name) > 0)
    );
  }
  return getActiveSizes(product).some((sz) => getSizeAvailableQty(product, sz) > 0);
}

function isProductOrderable(product: SamoProductItem): boolean {
  if (product.hiddenFromStore) return false;
  return hasAnyAvailableStock(product) || Boolean(product.preorderEnabled);
}

function isSelectionOrderable(
  product: SamoProductItem,
  size: string,
  colorName?: string
): boolean {
  if (product.hiddenFromStore) return false;
  if (product.isFullSet) return product.inStock || Boolean(product.preorderEnabled);
  return getSizeAvailableQty(product, size, colorName) > 0 || Boolean(product.preorderEnabled);
}

function configureInlineVideoForIos(vid: HTMLVideoElement): void {
  vid.defaultMuted = true;
  vid.muted = true;
  vid.playsInline = true;
  vid.setAttribute('muted', '');
  vid.setAttribute('playsinline', '');
  vid.setAttribute('webkit-playsinline', '');
}

interface ResolvedPin {
  pin: RunwayProductPin;
  indexNumber: number;
  product: SamoProductItem;
}

interface BagDropPayload {
  id: number;
  primaryImageUrl: string;
  secondaryImageUrl?: string;
  itemCount: number;
}

const SAMO_BAG_LOGO_URL = 'https://images.samoweave.com/logo/samo-weave-logo.png';

interface PoseTransform {
  x: number;
  y: number;
  scale: number;
  opacity: number;
  /** Atmospheric studio depth softening (1 = hero crisp, >1 = gentle studio bright wash) */
  depthTone: 'hero' | 'near' | 'far';
  zIndex: number;
  visible: boolean;
  isHero: boolean;
}

function getCircularOffset(index: number, activeIndex: number, total: number): number {
  if (total <= 1) return 0;
  let diff = (index - activeIndex) % total;
  if (diff < 0) diff += total;
  if (diff > total / 2) diff -= total;
  return diff;
}

function getForwardRank(index: number, activeIndex: number, total: number): number {
  if (total <= 1) return 0;
  return (((index - activeIndex) % total) + total) % total;
}

function computeFigurePose(params: {
  style: RunwayMotionStyle;
  index: number;
  activeIndex: number;
  total: number;
  stageWidth: number;
  isMobile: boolean;
  isFocused: boolean;
  dragShiftPx: number;
}): PoseTransform {
  const {
    style,
    index,
    activeIndex,
    total,
    stageWidth,
    isMobile,
    isFocused,
    dragShiftPx,
  } = params;

  const rel = getCircularOffset(index, activeIndex, total);
  const rank = getForwardRank(index, activeIndex, total);
  const isHero = index === activeIndex;

  if (isFocused) {
    if (isHero) {
      return {
        x: 0,
        y: isMobile ? 6 : 10,
        scale: isMobile ? 1.01 : 1.02,
        opacity: 1,
        depthTone: 'hero',
        zIndex: 35,
        visible: true,
        isHero: true,
      };
    }
    const pushDir = rel === 0 ? 1 : Math.sign(rel);
    return {
      x: pushDir * stageWidth * 0.68,
      y: -26,
      scale: 0.72,
      opacity: 0,
      depthTone: 'far',
      zIndex: 4,
      visible: false,
      isHero: false,
    };
  }

  // STYLE 1: 3D RING (Solid opaque human models orbiting around centered hero — matches Videos 1–4, 6, 7)
  if (style === 'ring') {
    const absRel = Math.abs(rel);

    if (isMobile) {
      // Mobile: full-bleed tall hero + strong left/right neighbors framing phone edges (exact match to Velvetica videos!)
      if (absRel > 1) {
        return {
          x: Math.sign(rel || 1) * stageWidth * 0.58,
          y: -28,
          scale: 0.62,
          opacity: 0,
          depthTone: 'far',
          zIndex: 5,
          visible: false,
          isHero: false,
        };
      }
      const xBase = rel === 0 ? 0 : Math.sign(rel) * Math.round(stageWidth * 0.39);
      return {
        x: xBase + dragShiftPx * (rel === 0 ? 0.55 : 0.32),
        y: rel === 0 ? 0 : -18,
        scale: rel === 0 ? 1.0 : 0.78,
        opacity: 1, // Solid non-ghost figures!
        depthTone: rel === 0 ? 'hero' : 'near',
        zIndex: rel === 0 ? 30 : 20,
        visible: true,
        isHero,
      };
    }

    // Desktop: 5-model full studio 3D Ring (center + 2 inner neighbors + 2 outer depth figures)
    if (absRel > 2) {
      return {
        x: Math.sign(rel || 1) * stageWidth * 0.2,
        y: -44,
        scale: 0.5,
        opacity: 0,
        depthTone: 'far',
        zIndex: 2,
        visible: false,
        isHero: false,
      };
    }
    const desktopOffsets: Record<number, { xPct: number; y: number; scale: number; z: number; tone: 'hero' | 'near' | 'far' }> = {
      0: { xPct: 0, y: 0, scale: 0.94, z: 30, tone: 'hero' },
      1: { xPct: 0.25, y: -18, scale: 0.78, z: 22, tone: 'near' },
      2: { xPct: 0.405, y: -34, scale: 0.63, z: 12, tone: 'far' },
    };
    const slot = desktopOffsets[absRel] || desktopOffsets[2];
    const sign = rel === 0 ? 0 : Math.sign(rel);
    return {
      x: sign * Math.round(stageWidth * slot.xPct) + dragShiftPx * (absRel === 0 ? 0.45 : 0.22),
      y: slot.y,
      scale: slot.scale,
      opacity: 1, // Solid opaque models so rear models NEVER bleed through front lapels!
      depthTone: slot.tone,
      zIndex: slot.z,
      visible: true,
      isHero,
    };
  }

  // STYLE 2: CATWALK CINEMA (Front-right hero, diagonal receding line-up to back-left + morph exit — Videos 5 & 6)
  if (style === 'catwalk') {
    const maxSlots = isMobile ? 3 : Math.min(5, total);
    if (rank >= maxSlots) {
      return {
        x: -stageWidth * 0.48,
        y: -48,
        scale: 0.4,
        opacity: 0,
        depthTone: 'far',
        zIndex: 2,
        visible: false,
        isHero: false,
      };
    }

    if (isMobile) {
      const xs = [stageWidth * 0.16, -stageWidth * 0.2, -stageWidth * 0.44];
      const scales = [1.0, 0.77, 0.58];
      const ys = [0, -18, -32];
      const tones: Array<'hero' | 'near' | 'far'> = ['hero', 'near', 'far'];
      return {
        x: Math.round(xs[rank]) + dragShiftPx * (rank === 0 ? 0.42 : 0.2),
        y: ys[rank],
        scale: scales[rank],
        opacity: 1,
        depthTone: tones[rank],
        zIndex: 30 - rank * 6,
        visible: true,
        isHero,
      };
    }

    const slots: Array<{ xPct: number; y: number; scale: number; tone: 'hero' | 'near' | 'far' }> = [
      { xPct: 0.22, y: 0, scale: 1.0, tone: 'hero' },
      { xPct: 0.01, y: -16, scale: 0.81, tone: 'near' },
      { xPct: -0.17, y: -30, scale: 0.66, tone: 'near' },
      { xPct: -0.31, y: -40, scale: 0.54, tone: 'far' },
      { xPct: -0.41, y: -48, scale: 0.45, tone: 'far' },
    ];
    const slot = slots[Math.min(rank, slots.length - 1)];
    return {
      x: Math.round(stageWidth * slot.xPct) + dragShiftPx * (rank === 0 ? 0.3 : 0.15),
      y: slot.y,
      scale: slot.scale,
      opacity: 1,
      depthTone: slot.tone,
      zIndex: 30 - rank * 5,
      visible: true,
      isHero,
    };
  }

  // STYLE 3: CLASSIC QUEUE (Front-left hero, receding perspective queue to back-right — Videos 5 & 6)
  const maxSlots = isMobile ? 3 : Math.min(5, total);
  if (rank >= maxSlots) {
    return {
      x: stageWidth * 0.48,
      y: -48,
      scale: 0.4,
      opacity: 0,
      depthTone: 'far',
      zIndex: 2,
      visible: false,
      isHero: false,
    };
  }

  if (isMobile) {
    const xs = [-stageWidth * 0.14, stageWidth * 0.22, stageWidth * 0.45];
    const scales = [1.0, 0.77, 0.58];
    const ys = [0, -18, -32];
    const tones: Array<'hero' | 'near' | 'far'> = ['hero', 'near', 'far'];
    return {
      x: Math.round(xs[rank]) + dragShiftPx * (rank === 0 ? 0.42 : 0.2),
      y: ys[rank],
      scale: scales[rank],
      opacity: 1,
      depthTone: tones[rank],
      zIndex: 30 - rank * 6,
      visible: true,
      isHero,
    };
  }

  const slots: Array<{ xPct: number; y: number; scale: number; tone: 'hero' | 'near' | 'far' }> = [
    { xPct: -0.22, y: 0, scale: 1.0, tone: 'hero' },
    { xPct: -0.01, y: -16, scale: 0.81, tone: 'near' },
    { xPct: 0.17, y: -30, scale: 0.66, tone: 'near' },
    { xPct: 0.30, y: -40, scale: 0.54, tone: 'far' },
    { xPct: 0.40, y: -48, scale: 0.45, tone: 'far' },
  ];
  const slot = slots[Math.min(rank, slots.length - 1)];
  return {
    x: Math.round(stageWidth * slot.xPct) + dragShiftPx * (rank === 0 ? 0.3 : 0.15),
    y: slot.y,
    scale: slot.scale,
    opacity: 1,
    depthTone: slot.tone,
    zIndex: 30 - rank * 5,
    visible: true,
    isHero,
  };
}

export const RunwayLookbookSection: React.FC<RunwayLookbookSectionProps> = ({
  config,
  products,
  forceViewportMode = 'auto',
  externalFocusRequest = null,
  shareBasePath,
  onAddToBag,
  onAddFullLook,
  onOpenProductModal,
}) => {
  const looks = useMemo(() => config.looks.filter((l) => l.modelImageUrl), [config.looks]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [focusPhase, setFocusPhase] = useState<'idle' | 'entering' | 'focused' | 'exiting'>('idle');
  const [showVideoSurface, setShowVideoSurface] = useState(false);
  const [prewarmExitCutout, setPrewarmExitCutout] = useState(false);
  const [activePinId, setActivePinId] = useState<string | null>(null);
  const [hoveredPinId, setHoveredPinId] = useState<string | null>(null);
  const [mobileSheetProduct, setMobileSheetProduct] = useState<SamoProductItem | null>(null);
  const [fullLookSheetOpen, setFullLookSheetOpen] = useState(false);
  const [excludedProductIds, setExcludedProductIds] = useState<Record<string, boolean>>({});
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});
  const [selectedColors, setSelectedColors] = useState<Record<string, string>>({});
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [fullLookAdded, setFullLookAdded] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [isHeroHovered, setIsHeroHovered] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [bagDrop, setBagDrop] = useState<BagDropPayload | null>(null);
  const [dragShiftPx, setDragShiftPx] = useState(0);
  const [isNearViewport, setIsNearViewport] = useState(false);
  const [isInViewport, setIsInViewport] = useState(false);

  // Lock background page scroll cleanly on iOS Safari & Instagram WKWebView when a bottom sheet is open
  useBodyScrollLock(Boolean(mobileSheetProduct || fullLookSheetOpen));

  const isFocused = focusPhase !== 'idle';
  const showNumberedPins = focusPhase === 'focused';
  const [morphGhost, setMorphGhost] = useState<{
    key: string;
    imageUrl: string;
    startX: number;
  } | null>(null);

  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [sectionWidth, setSectionWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const isMobile =
    forceViewportMode === 'mobile'
      ? true
      : forceViewportMode === 'desktop'
        ? false
        : sectionWidth < 1024;

  const [stageWidth, setStageWidth] = useState(() => (isMobile ? 358 : 880));
  const [reducedMotion, setReducedMotion] = useState(false);

  // Native pointer drag tracking (ZERO motion/react onPan click interference!)
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    lockedAxis: 'none' | 'x' | 'y';
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    lockedAxis: 'none',
  });
  const suppressClickUntilRef = useRef(0);
  const wheelAccumRef = useRef(0);
  const wheelLockUntilRef = useRef(0);
  const morphTimerRef = useRef<number | null>(null);
  const shareTimerRef = useRef<number | null>(null);
  const bagDropTimerRef = useRef<number | null>(null);
  const turnaroundVideoRef = useRef<HTMLVideoElement | null>(null);
  const syncPlayStartedUrlRef = useRef<string | null>(null);
  const hasPreloadedBagLogoRef = useRef(false);
  const hasPlayedIntroNudgeRef = useRef(false);
  const userInteractedRef = useRef(false);
  const deepLinkAppliedRef = useRef(false);

  const productById = useMemo(() => {
    const map = new Map<string, SamoProductItem>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const safeActiveIndex = looks.length > 0 ? Math.min(activeIndex, looks.length - 1) : 0;
  const activeLook: RunwayLook | undefined = looks[safeActiveIndex];
  const activeStyle: RunwayMotionStyle = isMobile ? config.mobileStyle : config.desktopStyle;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onMq = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onMq);

    const syncWidths = () => {
      const secW = sectionRef.current?.getBoundingClientRect().width || window.innerWidth;
      setSectionWidth(secW);
      const stW = stageRef.current?.getBoundingClientRect().width;
      if (stW && stW > 80) setStageWidth(stW);
    };
    syncWidths();
    window.addEventListener('resize', syncWidths, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncWidths);
      if (sectionRef.current) ro.observe(sectionRef.current);
      if (stageRef.current) ro.observe(stageRef.current);
    }

    return () => {
      mq.removeEventListener?.('change', onMq);
      window.removeEventListener('resize', syncWidths);
      ro?.disconnect();
    };
  }, [forceViewportMode]);

  useEffect(() => {
    return () => {
      if (morphTimerRef.current !== null) window.clearTimeout(morphTimerRef.current);
      if (shareTimerRef.current !== null) window.clearTimeout(shareTimerRef.current);
      if (bagDropTimerRef.current !== null) window.clearTimeout(bagDropTimerRef.current);
    };
  }, []);

  // Smart Hybrid Viewport Observer:
  // - Never competes with Hero Video at t=0s
  // - Warms visible cutouts + hero video metadata 600px BEFORE reaching THE RUNWAY
  // - Warms ONLY the 1 active hero video (preload="auto", ~350 KB) when entering viewport or hovered
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsNearViewport(true);
      setIsInViewport(true);
      return;
    }

    const nearObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsNearViewport(true);
          nearObserver.disconnect();
        }
      },
      { rootMargin: '450px 0px' }
    );

    const viewObserver = new IntersectionObserver(
      (entries) => {
        setIsInViewport(Boolean(entries[0]?.isIntersecting));
      },
      { rootMargin: '250px 0px' }
    );

    nearObserver.observe(el);
    viewObserver.observe(el);
    return () => {
      nearObserver.disconnect();
      viewObserver.disconnect();
    };
  }, []);

  const resolvedPins: ResolvedPin[] = useMemo(() => {
    if (!activeLook) return [];
    const list: ResolvedPin[] = [];
    activeLook.pins.forEach((pin) => {
      const product = productById.get(pin.productId);
      if (product && !product.hiddenFromStore) {
        list.push({ pin, indexNumber: list.length + 1, product });
      }
    });
    return list;
  }, [activeLook, productById]);

  useEffect(() => {
    if (resolvedPins.length === 0) return;
    setSelectedColors((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const { product } of resolvedPins) {
        const defaultColor = getDefaultColorName(product);
        if (!next[product.id] && defaultColor) {
          next[product.id] = defaultColor;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    setSelectedSizes((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const { product } of resolvedPins) {
        const activeColor = selectedColors[product.id] || getDefaultColorName(product);
        const currentSize = next[product.id];
        const sizes = getActiveSizes(product, activeColor);
        const isValidAndInStock =
          Boolean(currentSize) &&
          sizes.includes(currentSize) &&
          (getSizeAvailableQty(product, currentSize, activeColor) > 0 ||
            !hasAnyAvailableStock(product));
        if (!isValidAndInStock) {
          const bestSize = getFirstAvailableSize(product, activeColor);
          if (bestSize && bestSize !== currentSize) {
            next[product.id] = bestSize;
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [resolvedPins, selectedColors]);

  const handleSelectColorForProduct = useCallback(
    (product: SamoProductItem, colorName: string) => {
      setSelectedColors((prev) => ({ ...prev, [product.id]: colorName }));
      setSelectedSizes((prev) => {
        const currentSize = prev[product.id];
        const sizes = getActiveSizes(product, colorName);
        if (
          currentSize &&
          sizes.includes(currentSize) &&
          getSizeAvailableQty(product, currentSize, colorName) > 0
        ) {
          return prev;
        }
        return {
          ...prev,
          [product.id]: getFirstAvailableSize(product, colorName),
        };
      });
    },
    []
  );

  useEffect(() => {
    setActivePinId(null);
    setHoveredPinId(null);
    setIsHeroHovered(false);
    setFullLookAdded(false);
    setFullLookSheetOpen(false);
    setExcludedProductIds({});
    setShareCopied(false);
  }, [safeActiveIndex]);

  useEffect(() => {
    setIsHeroHovered(false);
    setVideoFailed(false);
    if (focusPhase === 'idle') {
      setShowVideoSurface(false);
      setPrewarmExitCutout(false);
      syncPlayStartedUrlRef.current = null;
      const vid = turnaroundVideoRef.current;
      if (vid) {
        configureInlineVideoForIos(vid);
        try {
          vid.pause();
        } catch {
          // Ignore
        }
        const raf = window.requestAnimationFrame(() => {
          const currentVid = turnaroundVideoRef.current;
          if (!currentVid) return;
          try {
            if (currentVid.paused && currentVid.currentTime > 0.04) {
              currentVid.currentTime = 0;
            }
          } catch {
            // Ignore seek before metadata
          }
        });
        return () => window.cancelAnimationFrame(raf);
      }
    }
  }, [safeActiveIndex, focusPhase, activeLook?.turnaroundVideoUrl]);

  // Reinforce iOS Safari / Instagram WKWebView inline muted attributes on active hero video mount
  useEffect(() => {
    const vid = turnaroundVideoRef.current;
    if (vid) {
      configureInlineVideoForIos(vid);
    }
  }, [activeLook?.id, activeLook?.turnaroundVideoUrl, isNearViewport, isFocused]);

  const resetFocusImmediate = useCallback(() => {
    syncPlayStartedUrlRef.current = null;
    const vid = turnaroundVideoRef.current;
    if (vid) {
      try {
        vid.pause();
      } catch {
        // Ignore
      }
    }
    setShowVideoSurface(false);
    setPrewarmExitCutout(false);
    setFocusPhase('idle');
    setActivePinId(null);
  }, []);

  const finishExitZeroFlash = useCallback(() => {
    const vid = turnaroundVideoRef.current;
    if (vid) {
      try {
        vid.pause();
      } catch {
        // Ignore
      }
    }
    syncPlayStartedUrlRef.current = null;
    // Single atomic React batch: hide <video> AND show identical .webp <img> in the exact same GPU frame (ZERO double-exposure, ZERO flash!)
    setShowVideoSurface(false);
    setPrewarmExitCutout(false);
    setFocusPhase('idle');
  }, []);

  const enterFocusMode = useCallback(
    (targetLook?: RunwayLook) => {
      const look = targetLook ?? activeLook;
      setActivePinId(null);
      setVideoFailed(false);
      setPrewarmExitCutout(false);
      setIsNearViewport(true);
      setIsInViewport(true);

      if (look?.turnaroundVideoUrl) {
        // Start playback SYNCHRONOUSLY inside the user's tap gesture so iPhone Low Power Mode & Instagram WKWebView NEVER block it!
        const vid = turnaroundVideoRef.current;
        const isSameHeroVideo =
          Boolean(vid) &&
          (!targetLook || targetLook.id === activeLook?.id) &&
          Boolean(look.turnaroundVideoUrl);
        if (vid && isSameHeroVideo) {
          configureInlineVideoForIos(vid);
          const alreadyAtStart = vid.currentTime <= 0.12;
          if (!alreadyAtStart) {
            try {
              vid.currentTime = 0;
            } catch {
              // Ignore seek before metadata
            }
          }
          setShowVideoSurface(alreadyAtStart && vid.readyState >= 2);
          syncPlayStartedUrlRef.current = look.turnaroundVideoUrl;
          const p = vid.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {
              // Let the entering useEffect retry or gracefully fall back to static cutout
              syncPlayStartedUrlRef.current = null;
              setShowVideoSurface(false);
            });
          }
        } else {
          syncPlayStartedUrlRef.current = null;
          setShowVideoSurface(false);
        }
        setFocusPhase('entering');
      } else {
        setShowVideoSurface(false);
        setFocusPhase('focused');
      }
    },
    [activeLook]
  );

  const exitFocusMode = useCallback(() => {
    setActivePinId(null);
    if (focusPhase === 'idle' || focusPhase === 'exiting') return;
    const vid = turnaroundVideoRef.current;
    if (
      !activeLook?.turnaroundVideoUrl ||
      videoFailed ||
      !vid ||
      !Number.isFinite(vid.duration) ||
      vid.duration <= 0.25
    ) {
      finishExitZeroFlash();
      return;
    }

    configureInlineVideoForIos(vid);
    const dur = vid.duration;
    const mid = dur * 0.5;
    try {
      if (focusPhase === 'entering' && vid.currentTime < mid) {
        // Symmetric jump so clicking back mid-move smoothly walks straight back to Frame 1
        vid.currentTime = Math.min(dur - 0.08, Math.max(mid, dur - vid.currentTime));
      } else if (vid.currentTime < mid - 0.04) {
        vid.currentTime = mid;
      }
    } catch {
      // Ignore seek error
    }

    setFocusPhase('exiting');
    const playPromise = vid.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        finishExitZeroFlash();
      });
    }
  }, [focusPhase, activeLook?.turnaroundVideoUrl, videoFailed, finishExitZeroFlash]);

  // Zero-flash hardware-decoded Frame-1 reveal + precision 2-phase midpoint pause & return watcher
  useEffect(() => {
    if (focusPhase !== 'entering' && focusPhase !== 'exiting') return;
    if (!activeLook?.turnaroundVideoUrl || videoFailed) {
      if (focusPhase === 'entering') setFocusPhase('focused');
      if (focusPhase === 'exiting') finishExitZeroFlash();
      return;
    }

    let cancelled = false;
    let rafId: number | null = null;
    let vfcId: number | null = null;
    let revealed = false;
    let exitWarmed = false;

    const revealSurface = () => {
      if (cancelled || revealed) return;
      revealed = true;
      setShowVideoSurface(true);
    };

    const startPlaybackIfEntering = () => {
      const vid = turnaroundVideoRef.current;
      if (!vid || cancelled) return;

      if (focusPhase === 'entering') {
        configureInlineVideoForIos(vid);
        const videoWithVfc = vid as HTMLVideoElement & {
          requestVideoFrameCallback?: (cb: () => void) => number;
          cancelVideoFrameCallback?: (id: number) => void;
        };
        if (typeof videoWithVfc.requestVideoFrameCallback === 'function') {
          vfcId = videoWithVfc.requestVideoFrameCallback(() => {
            revealSurface();
          });
        }
        const alreadyStartedSync =
          syncPlayStartedUrlRef.current === activeLook.turnaroundVideoUrl && !vid.paused;
        if (alreadyStartedSync) {
          if (vid.readyState >= 2 && vid.currentTime > 0.005) {
            revealSurface();
          }
          return;
        }
        try {
          if (vid.currentTime > 0.15) vid.currentTime = 0;
        } catch {
          // Ignore seek before metadata
        }
        const p = vid.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            if (!cancelled) {
              setVideoFailed(true);
              setShowVideoSurface(false);
              setFocusPhase('focused');
            }
          });
        }
      }
    };

    startPlaybackIfEntering();

    const tick = () => {
      if (cancelled) return;
      const vid = turnaroundVideoRef.current;
      if (vid && Number.isFinite(vid.duration) && vid.duration > 0.25) {
        const dur = vid.duration;
        const mid = dur * 0.5;
        if (focusPhase === 'entering') {
          if (!revealed && vid.readyState >= 2 && vid.currentTime > 0.01) {
            revealSurface();
          }
          if (vid.currentTime >= mid - 0.015 || vid.ended) {
            try {
              vid.pause();
            } catch {
              // Ignore
            }
            revealSurface();
            setFocusPhase('focused');
            return;
          }
        } else if (focusPhase === 'exiting') {
          if (!exitWarmed && vid.currentTime >= dur - 0.18) {
            exitWarmed = true;
            setPrewarmExitCutout(true);
          }
          if (vid.ended || vid.currentTime >= dur - 0.03) {
            finishExitZeroFlash();
            return;
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    // Safety guard so entering/exiting can never stall if a network or decoder hiccup happens
    const safetyTimeout = window.setTimeout(() => {
      if (cancelled) return;
      if (focusPhase === 'entering') {
        const vid = turnaroundVideoRef.current;
        if (vid) {
          try {
            vid.pause();
          } catch {
            // Ignore
          }
        }
        setFocusPhase('focused');
      } else if (focusPhase === 'exiting') {
        finishExitZeroFlash();
      }
    }, 6500);

    return () => {
      cancelled = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.clearTimeout(safetyTimeout);
      const vid = turnaroundVideoRef.current as
        | (HTMLVideoElement & { cancelVideoFrameCallback?: (id: number) => void })
        | null;
      if (vfcId !== null && vid && typeof vid.cancelVideoFrameCallback === 'function') {
        try {
          vid.cancelVideoFrameCallback(vfcId);
        } catch {
          // Ignore
        }
      }
    };
  }, [focusPhase, activeLook?.turnaroundVideoUrl, videoFailed, finishExitZeroFlash]);

  const warmBagLogo = useCallback(() => {
    if (hasPreloadedBagLogoRef.current || typeof window === 'undefined') return;
    hasPreloadedBagLogoRef.current = true;
    const preloadImg = new Image();
    preloadImg.decoding = 'async';
    preloadImg.src = SAMO_BAG_LOGO_URL;
  }, []);

  const triggerBagDropAnimation = useCallback(
    (items: Array<{ imageUrl: string }>) => {
      if (items.length === 0) return;
      warmBagLogo();
      if (bagDropTimerRef.current !== null) {
        window.clearTimeout(bagDropTimerRef.current);
      }
      setBagDrop({
        id: Date.now(),
        primaryImageUrl: items[0].imageUrl,
        secondaryImageUrl: items[1]?.imageUrl,
        itemCount: items.length,
      });
      bagDropTimerRef.current = window.setTimeout(() => {
        setBagDrop(null);
        bagDropTimerRef.current = null;
      }, reducedMotion ? 1100 : 1650);
    },
    [reducedMotion, warmBagLogo]
  );

  // External cross-link trigger ("Styled in The Runway ->" from ProductModal)
  useEffect(() => {
    if (!externalFocusRequest || looks.length === 0) return;
    const idx = looks.findIndex((l) => l.id === externalFocusRequest.lookId);
    if (idx < 0) return;
    userInteractedRef.current = true;
    hasPlayedIntroNudgeRef.current = true;
    setActiveIndex(idx);
    enterFocusMode(looks[idx]);
    setMobileSheetProduct(null);
    setFullLookSheetOpen(false);
    window.requestAnimationFrame(() => {
      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [externalFocusRequest, looks, enterFocusMode]);

  const handleShareActiveLook = async () => {
    if (!activeLook || typeof window === 'undefined') return;
    userInteractedRef.current = true;
    const slug = activeLook.title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const basePath = shareBasePath || window.location.pathname || '/';
    const shareUrl = `${window.location.origin}${basePath}?look=${encodeURIComponent(slug || activeLook.id)}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `SAMO — ${activeLook.title}`,
          url: shareUrl,
        });
        return;
      } catch (err) {
        // User intentionally dismissed native share sheet
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Otherwise fall through to clean clipboard copy
      }
    }

    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        // Ignore fallback copy failure
      }
    }
    if (shareTimerRef.current !== null) window.clearTimeout(shareTimerRef.current);
    setShareCopied(true);
    shareTimerRef.current = window.setTimeout(() => {
      setShareCopied(false);
      shareTimerRef.current = null;
    }, 1800);
  };

  // Upgrade #1: Read-only Instagram Story / Reel Deep-Link (?look=the-winter-edit or ?look=look-pinstripe)
  useEffect(() => {
    if (deepLinkAppliedRef.current || looks.length === 0 || typeof window === 'undefined') return;
    const rawParam = new URLSearchParams(window.location.search).get('look');
    if (!rawParam) return;
    const targetSlug = rawParam.trim().toLowerCase();
    if (!targetSlug) return;

    const toSlug = (s: string) =>
      s
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

    const matchedIndex = looks.findIndex(
      (look) => look.id.toLowerCase() === targetSlug || toSlug(look.title) === targetSlug
    );
    if (matchedIndex >= 0) {
      deepLinkAppliedRef.current = true;
      userInteractedRef.current = true;
      hasPlayedIntroNudgeRef.current = true;
      setActiveIndex(matchedIndex);
      enterFocusMode(looks[matchedIndex]);
      window.requestAnimationFrame(() => {
        sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [looks, enterFocusMode]);

  // Upgrade #2: One-time subtle "Living Runway" parallax hint on first scroll-in (zero URL side effects)
  useEffect(() => {
    if (
      reducedMotion ||
      looks.length <= 1 ||
      hasPlayedIntroNudgeRef.current ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return;
    }
    const el = sectionRef.current;
    if (!el) return;

    let t1: number | null = null;
    let t2: number | null = null;
    let t3: number | null = null;

    const clearAll = () => {
      if (t1 !== null) window.clearTimeout(t1);
      if (t2 !== null) window.clearTimeout(t2);
      if (t3 !== null) window.clearTimeout(t3);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting || hasPlayedIntroNudgeRef.current || userInteractedRef.current) {
          return;
        }
        hasPlayedIntroNudgeRef.current = true;
        observer.disconnect();
        t1 = window.setTimeout(() => {
          if (userInteractedRef.current) return;
          setDragShiftPx(-26);
          t2 = window.setTimeout(() => {
            if (userInteractedRef.current) return;
            setDragShiftPx(14);
            t3 = window.setTimeout(() => {
              if (userInteractedRef.current) return;
              setDragShiftPx(0);
            }, 340);
          }, 360);
        }, 1150);
      },
      { threshold: 0.5 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      clearAll();
    };
  }, [reducedMotion, looks.length]);

  const stepLook = useCallback(
    (delta: 1 | -1) => {
      if (looks.length <= 1) return;
      const currentLook = looks[safeActiveIndex];
      const nextIdx = (safeActiveIndex + delta + looks.length) % looks.length;

      if (activeStyle === 'catwalk' && delta === 1 && !isFocused && !reducedMotion && currentLook) {
        if (morphTimerRef.current !== null) window.clearTimeout(morphTimerRef.current);
        setMorphGhost({
          key: `${currentLook.id}-${Date.now()}`,
          imageUrl: currentLook.modelImageUrl,
          startX: Math.round(stageWidth * (isMobile ? 0.16 : 0.22)),
        });
        morphTimerRef.current = window.setTimeout(() => {
          setMorphGhost(null);
          morphTimerRef.current = null;
        }, 420);
      }

      resetFocusImmediate();
      setActiveIndex(nextIdx);
    },
    [looks, safeActiveIndex, activeStyle, isFocused, reducedMotion, isMobile, stageWidth, resetFocusImmediate]
  );

  const jumpToLook = useCallback(
    (index: number) => {
      if (index === safeActiveIndex) return;
      if (activeStyle === 'catwalk' && index === (safeActiveIndex + 1) % looks.length) {
        stepLook(1);
        return;
      }
      resetFocusImmediate();
      setActiveIndex(index);
    },
    [safeActiveIndex, activeStyle, looks.length, stepLook, resetFocusImmediate]
  );

  // MacBook trackpad horizontal two-finger scroll guard (prevents macOS Safari swipe-back!)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (isFocused || looks.length <= 1) return;
      const absX = Math.abs(e.deltaX);
      const absY = Math.abs(e.deltaY);
      if (absX > absY && absX > 2) {
        e.preventDefault();
        const now = Date.now();
        if (now < wheelLockUntilRef.current) return;
        wheelAccumRef.current += e.deltaX;
        if (Math.abs(wheelAccumRef.current) >= 46) {
          const dir: 1 | -1 = wheelAccumRef.current > 0 ? 1 : -1;
          wheelAccumRef.current = 0;
          wheelLockUntilRef.current = now + 380;
          stepLook(dir);
        }
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [isFocused, looks.length, stepLook]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (fullLookSheetOpen) {
          setFullLookSheetOpen(false);
        } else if (mobileSheetProduct) {
          setMobileSheetProduct(null);
        } else if (isFocused) {
          exitFocusMode();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullLookSheetOpen, mobileSheetProduct, isFocused, exitFocusMode]);

  // Native Pointer Drag Handlers (safe for buttons, vertical touch scroll, and zero onClick hijack!)
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    userInteractedRef.current = true;
    if (isFocused || looks.length <= 1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;

    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocityX: 0,
      lockedAxis: 'none',
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;

    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (d.lockedAxis === 'none') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        // Vertical page scroll wins immediately
        d.lockedAxis = 'y';
        d.active = false;
        return;
      }
      d.lockedAxis = 'x';
      suppressClickUntilRef.current = Date.now() + 340;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture unsupported
      }
    }

    if (d.lockedAxis === 'x') {
      const now = performance.now();
      const dt = Math.max(8, now - d.lastTime);
      d.velocityX = (e.clientX - d.lastX) / dt;
      d.lastX = e.clientX;
      d.lastTime = now;
      suppressClickUntilRef.current = Date.now() + 340;
      setDragShiftPx(Math.max(-140, Math.min(140, dx)));
    }
  };

  const finishStagePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const wasHorizontal = d.lockedAxis === 'x';
    const velocity = d.velocityX;
    d.active = false;
    d.pointerId = null;
    d.lockedAxis = 'none';

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    setDragShiftPx(0);
    if (!wasHorizontal) return;
    suppressClickUntilRef.current = Date.now() + 340;
    const projected = dx + velocity * 140;
    if (projected < -42) {
      stepLook(1);
    } else if (projected > 42) {
      stepLook(-1);
    }
  };

  const handleStageClickCapture = (e: React.MouseEvent) => {
    if (Date.now() < suppressClickUntilRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const isOrderable = (product: SamoProductItem) => isProductOrderable(product);

  const handleAddSinglePiece = (product: SamoProductItem) => {
    if (!isOrderable(product)) return;
    // Full Sets require per-piece sizing inside SAMO's ProductModal (matches handleTheEditAddToBag)
    if (product.isFullSet && onOpenProductModal) {
      onOpenProductModal(product);
      return;
    }
    const color = selectedColors[product.id] || getDefaultColorName(product);
    const size = selectedSizes[product.id] || getFirstAvailableSize(product, color);
    if (!isSelectionOrderable(product, size, color)) return;
    const colorImage = getActiveProductImage(product, color);
    onAddToBag(product, size, color, colorImage);
    triggerBagDropAnimation([{ imageUrl: colorImage }]);
    setAddedIds((prev) => ({ ...prev, [product.id]: true }));
    window.setTimeout(() => {
      setAddedIds((prev) => ({ ...prev, [product.id]: false }));
    }, 1800);
  };

  const orderablePins = useMemo(
    () => resolvedPins.filter(({ product }) => isProductOrderable(product)),
    [resolvedPins]
  );

  const lookTotals = useMemo(() => {
    let effectiveTotal = 0;
    let originalTotal = 0;
    let hasAnyDiscount = false;
    for (const { product } of orderablePins) {
      const p = getEffectiveProductPrice(product);
      effectiveTotal += p.effectivePrice;
      originalTotal += p.originalPrice;
      if (p.hasDiscount) hasAnyDiscount = true;
    }
    return { effectiveTotal, originalTotal, hasAnyDiscount };
  }, [orderablePins]);

  const commitFullLookItems = (targetPins: ResolvedPin[]) => {
    const standardPins = targetPins.filter(
      ({ product }) => isOrderable(product) && !product.isFullSet && !excludedProductIds[product.id]
    );
    const fullSetPin = targetPins.find(
      ({ product }) => isOrderable(product) && product.isFullSet && !excludedProductIds[product.id]
    );
    const items = standardPins
      .map(({ product }) => {
        const color = selectedColors[product.id] || getDefaultColorName(product);
        const size = selectedSizes[product.id] || getFirstAvailableSize(product, color);
        return {
          product,
          size,
          color,
          colorImage: getActiveProductImage(product, color),
        };
      })
      .filter((item) => isSelectionOrderable(item.product, item.size, item.color));

    if (items.length === 0 && fullSetPin && onOpenProductModal) {
      setFullLookSheetOpen(false);
      onOpenProductModal(fullSetPin.product);
      return;
    }
    if (items.length === 0) return;

    if (onAddFullLook) {
      onAddFullLook(items);
    } else {
      items.forEach((item) => onAddToBag(item.product, item.size, item.color, item.colorImage));
    }
    triggerBagDropAnimation(items.map((it) => ({ imageUrl: it.colorImage })));
    setFullLookSheetOpen(false);
    setFullLookAdded(true);
    window.setTimeout(() => setFullLookAdded(false), 2000);
  };

  const handleAddCompleteLook = () => {
    if (orderablePins.length === 0) return;
    // If the look only links a Full Set product, open SAMO's ProductModal for piece-by-piece sizing
    if (orderablePins.length === 1 && orderablePins[0].product.isFullSet && onOpenProductModal) {
      onOpenProductModal(orderablePins[0].product);
      return;
    }
    // Open the 1-step "Select Sizes for This Look" sheet whenever any orderable piece has multiple size/color choices
    const needsSizeConfirmation = orderablePins.some(({ product }) => {
      const colorOptions = getColorOptions(product);
      const activeSizes = getActiveSizes(
        product,
        selectedColors[product.id] || getDefaultColorName(product)
      );
      return activeSizes.length > 1 || colorOptions.length > 1;
    });
    if (needsSizeConfirmation) {
      setExcludedProductIds({});
      setFullLookSheetOpen(true);
      return;
    }
    commitFullLookItems(orderablePins);
  };

  const hasStealthPreviewParam =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('runwayPreview') === '1';

  if ((!config.enabled && !hasStealthPreviewParam) || looks.length === 0 || !activeLook) {
    return null;
  }

  const springTransition = reducedMotion
    ? { duration: 0.01 }
    : { type: 'spring' as const, stiffness: 270, damping: 31, mass: 0.9 };

  return (
    <section
      ref={sectionRef}
      aria-label={config.title || 'The Runway'}
      className={`relative z-0 isolate scroll-mt-16 w-full bg-[#FAFAFA] border-y border-zinc-200/75 ${
        isMobile ? 'samo-runway-section-mobile flex flex-col' : ''
      }`}
    >
      <div
        className={`w-full max-w-[1560px] mx-auto ${
          isMobile
            ? 'grow flex flex-col px-0 pt-5 pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+1.125rem))]'
            : 'px-5 lg:px-7 pt-7 pb-6 lg:pt-8 lg:pb-7'
        }`}
      >
        <div
          className={
            isMobile
              ? 'grow flex flex-col justify-between gap-2'
              : 'flex items-start gap-5 xl:gap-6'
          }
        >
          {/* LEFT / MAIN RUNWAY STAGE COLUMN */}
          <div
            className={
              isMobile
                ? 'grow min-w-0 flex flex-col'
                : 'flex-1 min-w-0 flex flex-col justify-between'
            }
          >
            {/* Header Bar */}
            <div
              className={`relative z-10 flex items-start justify-between gap-4 shrink-0 ${
                isMobile ? 'px-4 sm:px-6 mb-1.5' : 'mb-2.5'
              }`}
            >
              <div className="min-w-0">
                {isMobile && isFocused ? (
                  <h2 className="font-display text-[22px] font-semibold tracking-[-0.025em] text-zinc-950 leading-tight pt-1">
                    {activeLook.title}
                  </h2>
                ) : (
                  <div>
                    <h2 className="font-display text-[26px] sm:text-[32px] lg:text-[38px] font-semibold tracking-[-0.025em] leading-[1.06] text-zinc-950">
                      {config.title || 'THE RUNWAY'}
                    </h2>
                    {config.subtitle.trim() && (
                      <p className="mt-1.5 text-[12px] sm:text-[13px] text-zinc-500 leading-snug max-w-md">
                        {config.subtitle}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Top-Right Actions: Share Look + Focus Mode Exit (only when a model is clicked/focused) */}
              {isFocused && (
                <div className="shrink-0 flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="runway-share-look"
                    onClick={handleShareActiveLook}
                    aria-label={shareCopied ? 'Look link copied' : `Share ${activeLook.title}`}
                    title={shareCopied ? 'Link copied' : 'Share this look'}
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[40px] min-w-[40px] px-2.5 rounded-full bg-white border border-zinc-200 text-zinc-700 hover:border-zinc-950 hover:text-zinc-950 transition-colors text-[10px] font-mono-tabular uppercase tracking-[0.12em] cursor-pointer"
                  >
                    {shareCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-zinc-950" />
                        <span className="hidden sm:inline text-zinc-950">Copied</span>
                      </>
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    data-testid="runway-exit-focus"
                    onClick={exitFocusMode}
                    aria-label="Back to full runway lineup"
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[40px] min-w-[40px] px-3.5 rounded-full bg-white border border-zinc-300 text-zinc-950 hover:bg-zinc-950 hover:text-white transition-colors text-[11px] font-mono-tabular uppercase tracking-[0.12em] cursor-pointer shadow-xs"
                  >
                    {isMobile ? (
                      <X className="w-4 h-4" />
                    ) : (
                      <>
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Lineup</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Interactive 3D Runway Canvas (Native pointer swipe, zero GPU blur choke!) */}
            <div
              ref={stageRef}
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={finishStagePointer}
              onPointerCancel={finishStagePointer}
              onClickCapture={handleStageClickCapture}
              className={`relative isolate bg-[#FAFAFA] w-full overflow-hidden touch-pan-y overscroll-x-contain select-none ${
                isFocused ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
              } ${
                isMobile
                  ? 'grow min-h-[345px] min-[380px]:min-h-[390px] max-h-[432px] min-[380px]:max-h-[484px] md:max-h-[550px] mt-auto samo-runway-stage-mobile'
                  : 'h-[480px] xl:h-[520px] 2xl:h-[560px]'
              }`}
            >
              {/* Subtle architectural studio horizon floor gradient */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[25%] bg-gradient-to-t from-zinc-200/45 via-zinc-100/20 to-transparent"
              />

              {/* Catwalk Cinema Forward Morph Ghost */}
              <AnimatePresence>
                {morphGhost && (
                  <motion.div
                    key={morphGhost.key}
                    aria-hidden="true"
                    initial={{
                      x: morphGhost.startX,
                      y: 0,
                      scale: 1,
                      opacity: 0.9,
                    }}
                    animate={{
                      x: morphGhost.startX + (isMobile ? 26 : 38),
                      y: 12,
                      scale: 1.15,
                      opacity: 0,
                    }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    className={`pointer-events-none absolute ${
                      isMobile
                        ? 'bottom-1.5 left-1/2 -ml-[144px] w-[288px] min-[380px]:-ml-[161px] min-[380px]:w-[322px] md:-ml-[185px] md:w-[370px] h-[96%]'
                        : 'bottom-2 left-1/2 -ml-[193px] w-[386px] h-[96%]'
                    } flex items-end justify-center`}
                    style={{ zIndex: 40 }}
                  >
                    <img
                      src={morphGhost.imageUrl}
                      alt=""
                      draggable={false}
                      className="max-h-full max-w-full object-contain object-bottom"
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* All Runway Models */}
              {looks.map((look, idx) => {
                const pose = computeFigurePose({
                  style: activeStyle,
                  index: idx,
                  activeIndex: safeActiveIndex,
                  total: looks.length,
                  stageWidth,
                  isMobile,
                  isFocused,
                  dragShiftPx,
                });

                // Pre-mount <video> ONLY on the 1 active center hero once near viewport so onClick triggers
                // synchronous vid.play() (works even in iPhone Low Power Mode & Instagram WKWebView!).
                const shouldMountTurnaroundVideo =
                  pose.isHero &&
                  Boolean(look.turnaroundVideoUrl) &&
                  !videoFailed &&
                  (isFocused || isNearViewport);

                // Apply multiply strictly in Focus Mode (NEVER idle!) so neighbors never bleed through the hero cutout!
                const shouldApplyMultiply =
                  shouldMountTurnaroundVideo && isFocused;

                const videoPreloadMode: 'auto' | 'metadata' =
                  isFocused || isInViewport || isHeroHovered ? 'auto' : 'metadata';

                // Zero-blur instant-paint atmospheric depth grading (100% solid models, 60fps on every GPU!)
                const depthFilter =
                  reducedMotion || pose.depthTone !== 'far'
                    ? 'none'
                    : 'brightness(1.04) saturate(0.9)';

                return (
                  <motion.div
                    key={look.id}
                    data-testid={pose.isHero ? 'runway-hero-figure' : undefined}
                    initial={false}
                    animate={{
                      x: pose.x,
                      y: pose.y,
                      scale: pose.scale,
                      opacity: pose.opacity,
                    }}
                    transition={springTransition}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse' && pose.isHero && !isFocused) {
                        warmBagLogo();
                        setIsHeroHovered(true);
                      }
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType === 'mouse' && pose.isHero) {
                        setIsHeroHovered(false);
                      }
                    }}
                    onClick={() => {
                      if (Date.now() < suppressClickUntilRef.current) return;
                      warmBagLogo();
                      if (pose.isHero) {
                        if (focusPhase === 'idle') {
                          enterFocusMode(look);
                        } else {
                          exitFocusMode();
                        }
                      } else if (pose.visible && !isFocused) {
                        jumpToLook(idx);
                      }
                    }}
                    style={{
                      zIndex: pose.zIndex,
                      transformOrigin: 'center bottom',
                      pointerEvents: pose.visible ? 'auto' : 'none',
                      // Apply multiply from Frame 0 of Focus Mode (NEVER mid-playback or idle!) so zero layer-switch flash can occur!
                      mixBlendMode: shouldApplyMultiply ? 'multiply' : 'normal',
                    }}
                    className={`absolute ${
                      isMobile
                        ? 'bottom-1.5 left-1/2 -ml-[144px] w-[288px] min-[380px]:-ml-[161px] min-[380px]:w-[322px] md:-ml-[185px] md:w-[370px] h-[96%]'
                        : 'bottom-2 left-1/2 -ml-[193px] w-[386px] h-[96%]'
                    } flex items-end justify-center ${pose.visible ? 'cursor-pointer' : ''}`}
                  >
                    {/* Zero-blur softbox radial floor shadow beneath feet */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-[2px] left-1/2 -translate-x-1/2 w-[58%] h-[16px] rounded-full transition-opacity duration-200"
                      style={{
                        background:
                          'radial-gradient(ellipse at center, rgba(9,9,11,0.22) 0%, rgba(9,9,11,0.08) 48%, rgba(9,9,11,0) 76%)',
                        opacity: shouldApplyMultiply ? 0 : pose.isHero ? 1 : 0.65,
                      }}
                    />

                    {/* Model figure box locked to 560/810 aspect ratio so garment pins stay pixel-accurate */}
                    <div
                      className="relative h-full aspect-[560/810] max-w-full flex items-end justify-center"
                      style={{ filter: depthFilter }}
                    >
                      {/* LAYER A (z-10): Crisp .webp cutout behind opaque video — prewarmed on exit so iOS Safari GPU texture is ready before video hides */}
                      <img
                        src={look.modelImageUrl}
                        alt={look.title}
                        draggable={false}
                        loading={pose.visible || isNearViewport ? 'eager' : 'lazy'}
                        decoding={pose.isHero ? 'sync' : 'async'}
                        fetchPriority={pose.visible && isInViewport ? 'high' : 'low'}
                        style={{
                          opacity:
                            shouldApplyMultiply && showVideoSurface && !prewarmExitCutout
                              ? 0
                              : 1,
                        }}
                        className="relative z-10 h-full w-full object-contain object-bottom pointer-events-none select-none"
                      />

                      {/* LAYER B (z-20): Active Hero Focus Motion Video — pre-mounted metadata/auto, played synchronously on tap! */}
                      {shouldMountTurnaroundVideo && (
                        <video
                          key={`${look.id}-${look.turnaroundVideoUrl}`}
                          ref={turnaroundVideoRef}
                          data-testid="runway-turnaround-video"
                          data-focus-phase={focusPhase}
                          src={look.turnaroundVideoUrl}
                          muted
                          playsInline
                          preload={videoPreloadMode}
                          style={{ opacity: isFocused && showVideoSurface ? 1 : 0 }}
                          onEnded={() => {
                            if (focusPhase === 'exiting') {
                              finishExitZeroFlash();
                            } else if (focusPhase === 'entering') {
                              setShowVideoSurface(true);
                              setFocusPhase('focused');
                            }
                          }}
                          onError={() => {
                            setVideoFailed(true);
                            setShowVideoSurface(false);
                            setPrewarmExitCutout(false);
                            if (focusPhase === 'exiting') {
                              setFocusPhase('idle');
                            } else if (focusPhase === 'entering') {
                              setFocusPhase('focused');
                            }
                          }}
                          className="absolute inset-0 z-20 h-full w-full object-contain object-bottom pointer-events-none select-none"
                        />
                      )}

                      {/* Desktop-only subtle hover cue ("STEP FORWARD") — zero mobile clutter */}
                      <AnimatePresence>
                        {!isMobile && !isFocused && pose.isHero && isHeroHovered && (
                          <motion.div
                            data-testid="runway-step-forward-pill"
                            aria-hidden="true"
                            initial={{ opacity: 0, y: 6, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 4, scale: 0.96 }}
                            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                            className="pointer-events-none absolute bottom-[14%] left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-zinc-950/92 text-white shadow-[0_10px_28px_rgba(9,9,11,0.24)] font-mono-tabular text-[9.5px] font-medium uppercase tracking-[0.18em] whitespace-nowrap"
                          >
                            <span>Step Forward</span>
                            <ArrowRight className="w-3 h-3" />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </motion.div>
                );
              })}

              {/* Normal-Blend Numbered Garment Pins — ONLY render when focused (instant hide on exit so pins NEVER float over moving model!) */}
              {showNumberedPins && activeLook && (
                <div
                  key={`${activeLook.id}-pins-layer`}
                  data-testid="runway-pins-layer"
                  style={{
                    zIndex: 45,
                    transform: `translate3d(0px, ${isMobile ? 6 : 10}px, 0px) scale(${isMobile ? 1.01 : 1.02})`,
                    transformOrigin: 'center bottom',
                  }}
                  className={`pointer-events-none absolute ${
                    isMobile
                      ? 'bottom-1.5 left-1/2 -ml-[144px] w-[288px] min-[380px]:-ml-[161px] min-[380px]:w-[322px] md:-ml-[185px] md:w-[370px] h-[96%]'
                      : 'bottom-2 left-1/2 -ml-[193px] w-[386px] h-[96%]'
                  } flex items-end justify-center`}
                >
                  <div className="relative h-full aspect-[560/810] max-w-full">
                    {resolvedPins.map(({ pin, indexNumber, product }) => {
                      const isSelected = activePinId === pin.id;
                      const isSpotlit = hoveredPinId === pin.id;
                      return (
                        <motion.button
                          key={pin.id}
                          type="button"
                          data-testid={`runway-pin-${indexNumber}`}
                          initial={{ opacity: 0, scale: 0.72 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ duration: 0.2, delay: indexNumber * 0.04 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            userInteractedRef.current = true;
                            if (Date.now() < suppressClickUntilRef.current) return;
                            setActivePinId(pin.id);
                            if (isMobile) {
                              if (product.isFullSet && onOpenProductModal) {
                                onOpenProductModal(product);
                              } else {
                                setMobileSheetProduct(product);
                              }
                            }
                          }}
                          aria-label={`Inspect item ${indexNumber}: ${product.name}`}
                          style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                          className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 z-30 cursor-pointer focus:outline-none after:content-[''] after:absolute after:-inset-3"
                        >
                          <span
                            className={`w-[22px] h-[22px] sm:w-[26px] sm:h-[26px] rounded-full inline-flex items-center justify-center font-mono-tabular text-[9.5px] sm:text-[10px] font-semibold leading-none transition-transform duration-150 shadow-[0_3px_12px_rgba(9,9,11,0.18)] ${
                              isSelected || isSpotlit
                                ? 'bg-zinc-950 text-white scale-115 ring-3 ring-zinc-950/20'
                                : 'bg-white/95 text-zinc-950 border border-zinc-950/15 hover:bg-zinc-950 hover:text-white hover:scale-110'
                            }`}
                          >
                            {indexNumber}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Desktop Bottom Look Selector Track (Videos 5, 6, 7) */}
            {!isMobile && (
              <div className="relative z-10 mt-4 pt-3 border-t border-zinc-200/80 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="runway-prev"
                    onClick={() => stepLook(-1)}
                    aria-label="Previous runway look"
                    className="w-9 h-9 rounded-full border border-zinc-300 bg-white text-zinc-950 hover:bg-zinc-950 hover:text-white transition-colors flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    data-testid="runway-next"
                    onClick={() => stepLook(1)}
                    aria-label="Next runway look"
                    className="w-9 h-9 rounded-full border border-zinc-300 bg-white text-zinc-950 hover:bg-zinc-950 hover:text-white transition-colors flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Numbered Look Index Track */}
                <div className="flex-1 flex items-center justify-center gap-3.5 xl:gap-5 overflow-x-auto no-scrollbar px-2">
                  {looks.map((look, idx) => {
                    const isCurrent = idx === safeActiveIndex;
                    const num = String(idx + 1).padStart(2, '0');
                    return (
                      <button
                        key={look.id}
                        type="button"
                        onClick={() => jumpToLook(idx)}
                        className={`group relative py-1.5 flex items-center gap-2 transition-colors cursor-pointer shrink-0 ${
                          isCurrent ? 'text-zinc-950' : 'text-zinc-400 hover:text-zinc-700'
                        }`}
                      >
                        <span className="font-mono-tabular text-[11px] font-medium tracking-[0.08em]">
                          {num}
                        </span>
                        {isCurrent && (
                          <span className="font-sans text-[12px] font-medium tracking-[-0.01em] whitespace-nowrap">
                            {look.title}
                          </span>
                        )}
                        <span
                          className={`absolute left-0 right-0 bottom-0 h-[1.5px] transition-transform duration-200 origin-left ${
                            isCurrent ? 'bg-zinc-950 scale-x-100' : 'bg-zinc-300 scale-x-0 group-hover:scale-x-100'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (focusPhase === 'idle') {
                      enterFocusMode();
                    } else {
                      exitFocusMode();
                    }
                  }}
                  className="shrink-0 font-mono-tabular text-[10px] tracking-[0.14em] uppercase text-zinc-500 hover:text-zinc-950 transition-colors cursor-pointer"
                >
                  {isFocused ? 'EXIT FOCUS' : 'FOCUS LOOK'}
                </button>
              </div>
            )}
          </div>

          {/* RIGHT SIDEBAR (Desktop — Videos 2 & 7) */}
          {!isMobile && (
            <aside className="w-[304px] xl:w-[324px] shrink-0 self-center bg-white border border-zinc-200/85 rounded-[14px] flex flex-col overflow-hidden shadow-[0_2px_20px_rgba(9,9,11,0.035)]">
              <div className="px-4 pt-4 pb-2.5 border-b border-zinc-100">
                <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-zinc-950">
                  In this look
                </h3>
                <p className="text-[11px] text-zinc-500 mt-0.5">{activeLook.title}</p>
              </div>

              <div className="overflow-y-auto px-3.5 py-2.5 space-y-2 max-h-[300px] xl:max-h-[340px]">
                {resolvedPins.map(({ pin, indexNumber, product }) => {
                  const pricing = getEffectiveProductPrice(product);
                  const isExpanded = activePinId === pin.id;
                  const isAdded = Boolean(addedIds[product.id]);
                  const colorOptions = getColorOptions(product);
                  const chosenColor = selectedColors[product.id] || getDefaultColorName(product);
                  const activeSizes = getActiveSizes(product, chosenColor);
                  const chosenSize =
                    selectedSizes[product.id] && activeSizes.includes(selectedSizes[product.id])
                      ? selectedSizes[product.id]
                      : getFirstAvailableSize(product, chosenColor);
                  const activeThumbUrl = getActiveProductImage(product, chosenColor);
                  const orderable = isOrderable(product);
                  const canAddCurrentSelection =
                    orderable &&
                    (product.isFullSet || isSelectionOrderable(product, chosenSize, chosenColor));

                  return (
                    <div
                      key={pin.id}
                      onPointerEnter={(e) => {
                        if (e.pointerType === 'mouse') {
                          userInteractedRef.current = true;
                          setHoveredPinId(pin.id);
                        }
                      }}
                      onPointerLeave={(e) => {
                        if (e.pointerType === 'mouse') {
                          setHoveredPinId((prev) => (prev === pin.id ? null : prev));
                        }
                      }}
                      className={`rounded-[10px] border transition-colors ${
                        isExpanded
                          ? 'border-zinc-950 bg-zinc-50/70'
                          : 'border-zinc-200/80 bg-white hover:border-zinc-300'
                      }`}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setActivePinId(isExpanded ? null : pin.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActivePinId(isExpanded ? null : pin.id);
                          }
                        }}
                        className="p-2.5 flex items-center gap-3 cursor-pointer"
                      >
                        <div className="relative w-14 h-[70px] rounded-[7px] bg-[#F2F2F3] overflow-hidden shrink-0">
                          <img
                            src={activeThumbUrl}
                            alt={product.name}
                            loading="lazy"
                            decoding="async"
                            className={`w-full h-full object-cover ${
                              !orderable ? 'opacity-55 grayscale-[30%]' : ''
                            }`}
                          />
                          <span className="absolute top-1 left-1 w-4 h-4 rounded-full bg-zinc-950/90 text-white font-mono-tabular text-[9px] font-semibold flex items-center justify-center">
                            {indexNumber}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-tabular text-[9px] tracking-[0.14em] uppercase text-zinc-400 truncate">
                              {product.category}
                            </span>
                            {!hasAnyAvailableStock(product) && (
                              <span className="shrink-0 px-1.5 py-0.5 rounded bg-zinc-950 text-white font-mono-tabular text-[8px] tracking-[0.1em] uppercase">
                                {product.preorderEnabled ? 'Preorder' : 'Sold Out'}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono-tabular text-[11px] font-medium tracking-[0.04em] uppercase text-zinc-950 truncate">
                            {product.name}
                          </div>
                          <div className="mt-1 flex items-baseline gap-1.5 font-mono-tabular">
                            <span
                              className={
                                pricing.hasDiscount
                                  ? 'text-[11px] font-bold text-zinc-950'
                                  : 'text-[11px] font-medium text-zinc-700'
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
                          disabled={!orderable}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!orderable) return;
                            if (product.isFullSet && onOpenProductModal) {
                              onOpenProductModal(product);
                              return;
                            }
                            if (activeSizes.length <= 1 && colorOptions.length <= 1) {
                              handleAddSinglePiece(product);
                            } else {
                              setActivePinId(isExpanded ? null : pin.id);
                            }
                          }}
                          aria-label={isAdded ? `${product.name} added` : `Quick shop ${product.name}`}
                          className={`shrink-0 w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
                            !orderable
                              ? 'bg-zinc-100 border-zinc-200 text-zinc-300 cursor-not-allowed'
                              : isAdded || isExpanded
                                ? 'bg-zinc-950 border-zinc-950 text-white cursor-pointer'
                                : 'bg-white border-zinc-300 text-zinc-950 hover:bg-zinc-950 hover:text-white hover:border-zinc-950 cursor-pointer'
                          }`}
                        >
                          {isAdded ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      {/* Inline Quick-Shop Expand (Video 2 style) */}
                      {isExpanded && (
                        <div className="border-t border-zinc-200/80 p-3 space-y-2.5 bg-white/90 rounded-b-[10px]">
                          {colorOptions.length > 0 && (
                            <div>
                              <div className="font-mono-tabular text-[9px] uppercase tracking-[0.14em] text-zinc-400 mb-1.5">
                                Color: <span className="text-zinc-950">{chosenColor}</span>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {colorOptions.map((opt) => (
                                  <button
                                    key={opt.name}
                                    type="button"
                                    onClick={() => handleSelectColorForProduct(product, opt.name)}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono-tabular text-[10px] uppercase border cursor-pointer transition-colors ${
                                      chosenColor === opt.name
                                        ? 'border-zinc-950 bg-zinc-950 text-white'
                                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                                    }`}
                                  >
                                    {opt.hex && (
                                      <span
                                        className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                                        style={{ backgroundColor: opt.hex }}
                                      />
                                    )}
                                    <span>{opt.name}</span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {!product.isFullSet && (
                            <div>
                              <div className="font-mono-tabular text-[9px] uppercase tracking-[0.14em] text-zinc-400 mb-1.5">
                                Size
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {activeSizes.map((sz) => {
                                  const qty = getSizeAvailableQty(product, sz, chosenColor);
                                  const isOutOfStock = qty <= 0;
                                  const isDisabled = isOutOfStock && !product.preorderEnabled;
                                  return (
                                    <button
                                      key={sz}
                                      type="button"
                                      disabled={isDisabled}
                                      title={isOutOfStock ? `Size ${sz} — Sold out` : `Size ${sz}`}
                                      onClick={() =>
                                        setSelectedSizes((prev) => ({ ...prev, [product.id]: sz }))
                                      }
                                      className={`relative min-w-[36px] h-8 px-2.5 rounded-full font-mono-tabular text-[11px] font-medium border transition-colors ${
                                        isDisabled
                                          ? 'border-zinc-200 bg-zinc-50 text-zinc-400 line-through opacity-55 cursor-not-allowed'
                                          : chosenSize === sz
                                            ? 'border-zinc-950 bg-zinc-950 text-white cursor-pointer'
                                            : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-950 cursor-pointer'
                                      }`}
                                    >
                                      {sz}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <div className="flex items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              disabled={!canAddCurrentSelection}
                              onClick={() => handleAddSinglePiece(product)}
                              className="flex-1 h-9 rounded-[7px] bg-zinc-950 text-white hover:bg-zinc-800 disabled:opacity-40 font-mono-tabular text-[10px] font-medium tracking-[0.14em] uppercase transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              {isAdded ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Added</span>
                                </>
                              ) : product.isFullSet ? (
                                <span>Select Set Sizes</span>
                              ) : canAddCurrentSelection && hasAnyAvailableStock(product) ? (
                                <span>Add to bag</span>
                              ) : product.preorderEnabled ? (
                                <span>Preorder</span>
                              ) : (
                                <span>Sold out</span>
                              )}
                            </button>
                            {onOpenProductModal && (
                              <button
                                type="button"
                                onClick={() => onOpenProductModal(product)}
                                className="h-9 px-3 rounded-[7px] border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-950 hover:text-zinc-950 font-mono-tabular text-[10px] tracking-[0.1em] uppercase transition-colors cursor-pointer"
                              >
                                Details
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Sticky Desktop Complete-the-Look Footer */}
              <div className="p-4 border-t border-zinc-100 bg-[#FCFCFC]">
                <div className="flex items-baseline justify-between mb-3">
                  <div className="text-[12px] font-semibold text-zinc-950">
                    {resolvedPins.length > 1 ? 'Complete the look' : 'Look total'}
                  </div>
                  <div className="flex items-baseline gap-1.5 font-mono-tabular">
                    <span className="text-[14px] font-bold text-zinc-950">
                      ${lookTotals.effectiveTotal.toLocaleString()}
                    </span>
                    {lookTotals.hasAnyDiscount && (
                      <span className="text-[12px] font-bold text-zinc-400 line-through">
                        ${lookTotals.originalTotal.toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={orderablePins.length === 0}
                  onClick={handleAddCompleteLook}
                  className="w-full min-h-[44px] px-4 rounded-[8px] bg-zinc-950 text-white hover:bg-zinc-800 disabled:opacity-40 active:scale-[0.99] transition-[background-color,transform] duration-150 font-mono-tabular text-[11px] font-medium tracking-[0.14em] uppercase flex items-center justify-center gap-2 cursor-pointer"
                >
                  {orderablePins.length === 0 ? (
                    <span>Sold out</span>
                  ) : fullLookAdded ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Added to bag</span>
                    </>
                  ) : (
                    <>
                      <span>Add to bag — ${lookTotals.effectiveTotal.toLocaleString()}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </aside>
          )}

          {/* MOBILE COMPACT BOTTOM LOOK PANEL */}
          {isMobile && (
            <div className="mx-3 sm:mx-5 md:mx-auto md:w-full md:max-w-[540px] bg-white border border-zinc-200/85 rounded-[16px] px-3 py-2.5 shadow-[0_4px_20px_rgba(9,9,11,0.05)]">
              <div className="mb-1.5">
                <h3 className="text-[13px] font-semibold tracking-[-0.015em] text-zinc-950 truncate">
                  {activeLook.title}
                </h3>
              </div>

              {/* Slim Horizontal Product Mini-Cards (next item peeks cleanly on right edge) */}
              <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-0.5 px-0.5">
                {resolvedPins.map(({ pin, indexNumber, product }) => {
                  const pricing = getEffectiveProductPrice(product);
                  const isAdded = Boolean(addedIds[product.id]);
                  const orderable = isOrderable(product);
                  const chosenColor = selectedColors[product.id] || getDefaultColorName(product);
                  const activeThumbUrl = getActiveProductImage(product, chosenColor);
                  return (
                    <div
                      key={pin.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setActivePinId(pin.id);
                        if (product.isFullSet && onOpenProductModal) {
                          onOpenProductModal(product);
                        } else {
                          setMobileSheetProduct(product);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActivePinId(pin.id);
                          if (product.isFullSet && onOpenProductModal) {
                            onOpenProductModal(product);
                          } else {
                            setMobileSheetProduct(product);
                          }
                        }
                      }}
                      className={`${
                        resolvedPins.length === 1 ? 'w-full' : 'w-[83%]'
                      } shrink-0 rounded-[10px] border border-zinc-200/80 bg-[#FAFAFA] px-2 py-1.5 flex items-center gap-2.5 cursor-pointer active:scale-[0.99] transition-transform`}
                    >
                      <div className="relative w-11 h-12 rounded-[6px] bg-[#EFEFEF] overflow-hidden shrink-0">
                        <img
                          src={activeThumbUrl}
                          alt={product.name}
                          loading="lazy"
                          decoding="async"
                          className={`w-full h-full object-cover ${
                            !orderable ? 'opacity-55 grayscale-[30%]' : ''
                          }`}
                        />
                        <span className="absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full bg-zinc-950/90 text-white font-mono-tabular text-[8px] font-semibold flex items-center justify-center">
                          {indexNumber}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-tabular text-[8px] tracking-[0.14em] uppercase text-zinc-400 truncate">
                            {product.category}
                          </span>
                          {!hasAnyAvailableStock(product) && (
                            <span className="shrink-0 px-1 py-0.5 rounded bg-zinc-950 text-white font-mono-tabular text-[7.5px] uppercase">
                              {product.preorderEnabled ? 'Preorder' : 'Sold Out'}
                            </span>
                          )}
                        </div>
                        <div className="font-mono-tabular text-[10.5px] font-medium uppercase text-zinc-950 truncate leading-tight">
                          {product.name}
                        </div>
                        <div className="mt-0.5 flex items-baseline gap-1.5 font-mono-tabular">
                          <span className="text-[10.5px] font-bold text-zinc-950">
                            ${pricing.effectivePrice.toLocaleString()}
                          </span>
                          {pricing.hasDiscount && (
                            <span className="text-[12px] font-bold text-zinc-950 line-through">
                              ${pricing.originalPrice.toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!orderable}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!orderable) return;
                          setActivePinId(pin.id);
                          if (product.isFullSet && onOpenProductModal) {
                            onOpenProductModal(product);
                          } else {
                            setMobileSheetProduct(product);
                          }
                        }}
                        aria-label={`Select size for ${product.name}`}
                        className={`relative shrink-0 w-7 h-7 rounded-full border flex items-center justify-center after:content-[''] after:absolute after:-inset-2 ${
                          !orderable
                            ? 'bg-zinc-100 border-zinc-200 text-zinc-300 cursor-not-allowed'
                            : isAdded
                              ? 'bg-zinc-950 border-zinc-950 text-white cursor-pointer'
                              : 'bg-white border-zinc-300 text-zinc-950 cursor-pointer'
                        }`}
                      >
                        {isAdded ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Mobile Primary CTA */}
              <button
                type="button"
                disabled={orderablePins.length === 0}
                onClick={handleAddCompleteLook}
                className="mt-2 w-full min-h-[42px] rounded-[9px] bg-zinc-950 text-white disabled:opacity-40 active:scale-[0.99] transition-transform font-mono-tabular text-[10.5px] font-medium tracking-[0.12em] uppercase flex items-center justify-center gap-2 cursor-pointer"
              >
                {orderablePins.length === 0 ? (
                  <span>Sold out</span>
                ) : fullLookAdded ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Added to bag</span>
                  </>
                ) : (
                  <span>Add to bag — ${lookTotals.effectiveTotal.toLocaleString()}</span>
                )}
              </button>

              <div className="mt-2 flex items-center justify-center gap-1.5">
                {looks.map((look, idx) => (
                  <button
                    key={look.id}
                    type="button"
                    onClick={() => jumpToLook(idx)}
                    aria-label={`View look ${idx + 1}: ${look.title}`}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === safeActiveIndex ? 'w-4 bg-zinc-950' : 'w-1.5 bg-zinc-300'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MOBILE BOTTOM SHEET QUICK-SHOP (Portaled above Navbar/overlays) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {mobileSheetProduct && (
              <div className="fixed inset-0 z-[70] flex items-end justify-center">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  onClick={() => setMobileSheetProduct(null)}
                  className="absolute inset-0 bg-zinc-950/45"
                />

                <motion.div
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={{ type: 'spring', stiffness: 360, damping: 36 }}
                  className="relative z-10 w-full max-w-lg max-h-[88svh] overflow-y-auto overscroll-contain bg-white rounded-t-[22px] px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl"
                >
              <div className="w-10 h-1 rounded-full bg-zinc-200 mx-auto mb-4" />

              {(() => {
                const product = mobileSheetProduct;
                const pricing = getEffectiveProductPrice(product);
                const colorOptions = getColorOptions(product);
                const chosenColor = selectedColors[product.id] || getDefaultColorName(product);
                const activeSizes = getActiveSizes(product, chosenColor);
                const chosenSize =
                  selectedSizes[product.id] && activeSizes.includes(selectedSizes[product.id])
                    ? selectedSizes[product.id]
                    : getFirstAvailableSize(product, chosenColor);
                const activeThumbUrl = getActiveProductImage(product, chosenColor);
                const isAdded = Boolean(addedIds[product.id]);
                const canAddCurrentSelection =
                  isOrderable(product) &&
                  (product.isFullSet || isSelectionOrderable(product, chosenSize, chosenColor));

                return (
                  <div className="space-y-4">
                    <div className="flex items-start gap-3.5">
                      <div className="w-16 h-20 rounded-[9px] bg-[#F3F3F4] overflow-hidden shrink-0">
                        <img
                          src={activeThumbUrl}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-mono-tabular text-[10px] tracking-[0.14em] uppercase text-zinc-400">
                          {product.category}
                        </div>
                        <h4 className="font-mono-tabular text-[13px] font-semibold uppercase text-zinc-950 mt-0.5">
                          {product.name}
                        </h4>
                        <div className="mt-1 flex items-baseline gap-2 font-mono-tabular">
                          <span className="text-[14px] font-bold text-zinc-950">
                            ${pricing.effectivePrice.toLocaleString()}
                          </span>
                          {pricing.hasDiscount && (
                            <span className="text-[16px] font-bold text-zinc-950 line-through">
                              ${pricing.originalPrice.toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMobileSheetProduct(null)}
                        aria-label="Close quick shop"
                        className="w-9 h-9 rounded-full bg-zinc-100 text-zinc-950 flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {colorOptions.length > 0 && (
                      <div>
                        <div className="font-mono-tabular text-[10px] tracking-[0.14em] uppercase text-zinc-500 mb-2">
                          Color: <span className="text-zinc-950 font-medium">{chosenColor}</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {colorOptions.map((opt) => (
                            <button
                              key={opt.name}
                              type="button"
                              onClick={() => handleSelectColorForProduct(product, opt.name)}
                              className={`inline-flex items-center gap-2 px-3 h-9 rounded-full font-mono-tabular text-[11px] uppercase border cursor-pointer ${
                                chosenColor === opt.name
                                  ? 'border-zinc-950 bg-zinc-950 text-white'
                                  : 'border-zinc-200 text-zinc-800'
                              }`}
                            >
                              {opt.hex && (
                                <span
                                  className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                                  style={{ backgroundColor: opt.hex }}
                                />
                              )}
                              <span>{opt.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {!product.isFullSet && (
                      <div>
                        <div className="font-mono-tabular text-[10px] tracking-[0.14em] uppercase text-zinc-500 mb-2">
                          Select Size
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {activeSizes.map((sz) => {
                            const qty = getSizeAvailableQty(product, sz, chosenColor);
                            const isOutOfStock = qty <= 0;
                            const isDisabled = isOutOfStock && !product.preorderEnabled;
                            return (
                              <button
                                key={sz}
                                type="button"
                                disabled={isDisabled}
                                title={isOutOfStock ? `Size ${sz} — Sold out` : `Size ${sz}`}
                                onClick={() =>
                                  setSelectedSizes((prev) => ({ ...prev, [product.id]: sz }))
                                }
                                className={`min-w-[46px] h-11 px-3.5 rounded-full font-mono-tabular text-[12px] font-medium border transition-colors ${
                                  isDisabled
                                    ? 'border-zinc-200 bg-zinc-50 text-zinc-400 line-through opacity-55 cursor-not-allowed'
                                    : chosenSize === sz
                                      ? 'border-zinc-950 bg-zinc-950 text-white cursor-pointer'
                                      : 'border-zinc-300 bg-white text-zinc-900 cursor-pointer'
                                }`}
                              >
                                {sz}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col gap-2 pt-1">
                      <button
                        type="button"
                        disabled={!canAddCurrentSelection}
                        onClick={() => {
                          setMobileSheetProduct(null);
                          handleAddSinglePiece(product);
                        }}
                        className="w-full min-h-[48px] rounded-[10px] bg-zinc-950 text-white disabled:opacity-40 font-mono-tabular text-[11px] font-medium tracking-[0.14em] uppercase flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {!canAddCurrentSelection ? (
                          <span>Sold out</span>
                        ) : isAdded ? (
                          <>
                            <Check className="w-4 h-4" />
                            <span>Added to bag</span>
                          </>
                        ) : product.isFullSet ? (
                          <>
                            <ShoppingBag className="w-4 h-4" />
                            <span>Select Set Sizes</span>
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="w-4 h-4" />
                            <span>{hasAnyAvailableStock(product) ? 'Add to bag' : 'Preorder'}</span>
                          </>
                        )}
                      </button>

                      {onOpenProductModal && (
                        <button
                          type="button"
                          onClick={() => {
                            setMobileSheetProduct(null);
                            onOpenProductModal(product);
                          }}
                          className="w-full min-h-[40px] font-mono-tabular text-[10px] tracking-[0.14em] uppercase text-zinc-500 hover:text-zinc-950 cursor-pointer"
                        >
                          View Details
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* 1-STEP FULL-LOOK SIZE SELECTOR SHEET (Portaled above Navbar/overlays) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {fullLookSheetOpen && (
              <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  onClick={() => setFullLookSheetOpen(false)}
                  className="absolute inset-0 bg-zinc-950/45"
                />

                <motion.div
                  initial={{ y: 40, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 40, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                  className="relative z-10 w-full max-w-lg bg-white rounded-t-[22px] sm:rounded-[18px] shadow-2xl border border-zinc-200/80 max-h-[85svh] flex flex-col overflow-hidden"
                >
              <div className="sm:hidden w-10 h-1 rounded-full bg-zinc-200 mx-auto mt-3" />

              <div className="px-5 pt-4 pb-3 border-b border-zinc-100 flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-[15px] font-semibold tracking-[-0.015em] text-zinc-950">
                    Select Your Sizes
                  </h4>
                  <p className="text-[11px] text-zinc-500 mt-0.5">{activeLook.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setFullLookSheetOpen(false)}
                  aria-label="Close size selector"
                  className="w-9 h-9 rounded-full bg-zinc-100 text-zinc-950 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-3.5">
                {resolvedPins.map(({ pin, indexNumber, product }) => {
                  const pricing = getEffectiveProductPrice(product);
                  const orderable = isOrderable(product);
                  const included = orderable && !excludedProductIds[product.id];
                  const colorOptions = getColorOptions(product);
                  const chosenColor = selectedColors[product.id] || getDefaultColorName(product);
                  const activeSizes = getActiveSizes(product, chosenColor);
                  const chosenSize =
                    selectedSizes[product.id] && activeSizes.includes(selectedSizes[product.id])
                      ? selectedSizes[product.id]
                      : getFirstAvailableSize(product, chosenColor);
                  const activeThumbUrl = getActiveProductImage(product, chosenColor);

                  return (
                    <div
                      key={pin.id}
                      className={`p-3 rounded-[12px] border transition-colors ${
                        !orderable
                          ? 'border-zinc-200/70 bg-zinc-50/70 opacity-65'
                          : included
                            ? 'border-zinc-950/20 bg-white'
                            : 'border-zinc-200 bg-zinc-50/50 opacity-65'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative w-12 h-14 rounded-[7px] bg-[#F2F2F3] overflow-hidden shrink-0">
                          <img
                            src={activeThumbUrl}
                            alt={product.name}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-zinc-950/90 text-white font-mono-tabular text-[8.5px] font-semibold flex items-center justify-center">
                            {indexNumber}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-tabular text-[9px] tracking-[0.14em] uppercase text-zinc-400">
                              {product.category}
                            </span>
                            {!hasAnyAvailableStock(product) && (
                              <span className="px-1.5 py-0.5 rounded bg-zinc-950 text-white font-mono-tabular text-[8px] uppercase">
                                {product.preorderEnabled ? 'Preorder' : 'Sold Out'}
                              </span>
                            )}
                          </div>
                          <div className="font-mono-tabular text-[11.5px] font-semibold uppercase text-zinc-950 truncate">
                            {product.name}
                          </div>
                          <div className="font-mono-tabular text-[11.5px] font-bold text-zinc-950 mt-0.5">
                            ${pricing.effectivePrice.toLocaleString()}
                          </div>
                        </div>

                        {orderable && resolvedPins.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExcludedProductIds((prev) => ({
                                ...prev,
                                [product.id]: !prev[product.id],
                              }))
                            }
                            aria-label={included ? `Skip ${product.name}` : `Include ${product.name}`}
                            className={`shrink-0 h-7 px-2.5 rounded-full font-mono-tabular text-[9.5px] uppercase tracking-[0.08em] border cursor-pointer ${
                              included
                                ? 'border-zinc-950 bg-zinc-950 text-white'
                                : 'border-zinc-300 bg-white text-zinc-500'
                            }`}
                          >
                            {included ? 'Included' : 'Skipped'}
                          </button>
                        )}
                      </div>

                      {included && (
                        <div className="mt-3 pt-2.5 border-t border-zinc-100 space-y-2">
                          {colorOptions.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {colorOptions.map((opt) => (
                                <button
                                  key={opt.name}
                                  type="button"
                                  onClick={() => handleSelectColorForProduct(product, opt.name)}
                                  className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full font-mono-tabular text-[10px] uppercase border cursor-pointer ${
                                    chosenColor === opt.name
                                      ? 'border-zinc-950 bg-zinc-950 text-white'
                                      : 'border-zinc-200 bg-white text-zinc-700'
                                  }`}
                                >
                                  {opt.hex && (
                                    <span
                                      className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                                      style={{ backgroundColor: opt.hex }}
                                    />
                                  )}
                                  <span>{opt.name}</span>
                                </button>
                              ))}
                            </div>
                          )}

                          {product.isFullSet && onOpenProductModal ? (
                            <button
                              type="button"
                              onClick={() => {
                                setFullLookSheetOpen(false);
                                onOpenProductModal(product);
                              }}
                              className="h-8 px-3 rounded-full border border-zinc-300 bg-white text-zinc-900 hover:border-zinc-950 font-mono-tabular text-[10px] uppercase tracking-[0.1em] cursor-pointer"
                            >
                              Choose Full Set Sizes →
                            </button>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {activeSizes.map((sz) => {
                                const qty = getSizeAvailableQty(product, sz, chosenColor);
                                const isOutOfStock = qty <= 0;
                                const isDisabled = isOutOfStock && !product.preorderEnabled;
                                return (
                                  <button
                                    key={sz}
                                    type="button"
                                    disabled={isDisabled}
                                    title={isOutOfStock ? `Size ${sz} — Sold out` : `Size ${sz}`}
                                    onClick={() =>
                                      setSelectedSizes((prev) => ({ ...prev, [product.id]: sz }))
                                    }
                                    className={`min-w-[40px] h-9 px-3 rounded-full font-mono-tabular text-[11px] font-medium border ${
                                      isDisabled
                                        ? 'border-zinc-200 bg-zinc-50 text-zinc-400 line-through opacity-55 cursor-not-allowed'
                                        : chosenSize === sz
                                          ? 'border-zinc-950 bg-zinc-950 text-white cursor-pointer'
                                          : 'border-zinc-300 bg-white text-zinc-800 hover:border-zinc-950 cursor-pointer'
                                    }`}
                                  >
                                    {sz}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {(() => {
                const selectedPins = orderablePins.filter(
                  ({ product }) => !excludedProductIds[product.id]
                );
                const selectedSum = selectedPins.reduce(
                  (acc, { product }) => acc + getEffectiveProductPrice(product).effectivePrice,
                  0
                );
                return (
                  <div className="px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-zinc-100 bg-[#FCFCFC]">
                    <button
                      type="button"
                      disabled={selectedPins.length === 0}
                      onClick={() => commitFullLookItems(selectedPins)}
                      className="w-full min-h-[46px] px-4 rounded-[10px] bg-zinc-950 text-white hover:bg-zinc-800 disabled:opacity-40 font-mono-tabular text-[11px] font-medium tracking-[0.14em] uppercase flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>
                        {selectedPins.length === 0
                          ? 'Select at least 1 piece'
                          : `Add to bag — $${selectedSum.toLocaleString()}`}
                      </span>
                    </button>
                  </div>
                );
              })()}
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* SAMO BOUTIQUE PAPER SHOPPING BAG DROP (~1.5s, Delicate Quiet-Luxury Scale, Official SAMO Logo) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {bagDrop && (
              <div
                key={bagDrop.id}
                data-testid="runway-bag-drop"
                aria-hidden="true"
                className={`pointer-events-none fixed z-[75] flex flex-col items-center ${
                  isMobile
                    ? 'inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))]'
                    : 'right-7 bottom-7'
                }`}
              >
                <motion.div
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.92 }}
                  animate={
                    reducedMotion
                      ? { opacity: 1 }
                      : {
                          opacity: 1,
                          y: 0,
                          scale: 1,
                          scaleY: [1, 1, 0.9, 1.05, 0.99, 1],
                          scaleX: [1, 1, 1.06, 0.97, 1.01, 1],
                        }
                  }
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.94 }}
                  transition={
                    reducedMotion
                      ? { duration: 0.16 }
                      : {
                          opacity: { duration: 0.2, ease: 'easeOut' },
                          y: { type: 'spring', stiffness: 360, damping: 28 },
                          scale: { type: 'spring', stiffness: 360, damping: 28 },
                          scaleY: {
                            duration: 1.32,
                            times: [0, 0.68, 0.77, 0.87, 0.94, 1],
                            ease: 'easeOut',
                          },
                          scaleX: {
                            duration: 1.32,
                            times: [0, 0.68, 0.77, 0.87, 0.94, 1],
                            ease: 'easeOut',
                          },
                        }
                  }
                  style={{ transformOrigin: 'center bottom' }}
                  className="relative flex flex-col items-center"
                >
                  {/* 3-Layer Paper Shopping Bag Assembly (35% Smaller Quiet-Luxury Scale) */}
                  <div className="relative w-[94px] h-[168px] flex items-end justify-center">
                    {/* LAYER 1 (z-10): Back Ribbon Handle + Darkened Open Bag Interior */}
                    <svg
                      viewBox="0 0 94 32"
                      fill="none"
                      className="absolute top-[50px] left-0 w-[94px] h-[32px] z-10 overflow-visible"
                    >
                      <path
                        d="M33.5 28 C33.5 8, 60.5 8, 60.5 28"
                        stroke="#27272a"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    </svg>
                    <div
                      className="absolute bottom-[80px] left-[3px] right-[3px] h-[16px] z-10 rounded-t-[2.5px] border-x border-t border-zinc-300"
                      style={{
                        background:
                          'linear-gradient(180deg, #d4d4d8 0%, #e4e4e7 55%, #f4f4f5 100%)',
                      }}
                    />

                    {/* LAYER 2 (z-20): Actual Added Garment Card Visibly Floating Above Bag, Then Dropping Inside */}
                    {!reducedMotion && (
                      <div
                        data-testid="runway-bag-drop-item"
                        className="absolute top-0 inset-x-0 bottom-[6px] z-20 flex items-start justify-center overflow-hidden"
                      >
                        <motion.div
                          initial={{ y: -6, scale: 0.84, rotate: -7, opacity: 0 }}
                          animate={{
                            y: [-6, 6, 9, 106],
                            scale: [0.84, 1.04, 1.02, 0.7],
                            rotate: [-7, -4, -2, 0],
                            opacity: [0, 1, 1, 1],
                          }}
                          transition={{
                            delay: 0.14,
                            duration: 0.84,
                            times: [0, 0.28, 0.42, 1],
                            ease: [0.22, 0.68, 0.25, 1],
                          }}
                          className="relative"
                        >
                          {bagDrop.secondaryImageUrl && (
                            <div className="absolute -right-2 top-1.5 w-[44px] h-[55px] rounded-[5px] bg-white p-[2px] border border-zinc-200 shadow-sm rotate-[8deg] overflow-hidden">
                              <img
                                src={bagDrop.secondaryImageUrl}
                                alt=""
                                className="w-full h-full object-cover rounded-[3.5px] bg-[#F2F2F3]"
                              />
                            </div>
                          )}
                          <div className="relative w-[50px] h-[62px] rounded-[6px] bg-white p-[2.5px] border border-zinc-200 shadow-[0_10px_22px_rgba(9,9,11,0.22)] overflow-hidden">
                            <img
                              src={bagDrop.primaryImageUrl}
                              alt=""
                              className="w-full h-full object-cover rounded-[4px] bg-[#F2F2F3]"
                            />
                          </div>
                        </motion.div>
                      </div>
                    )}

                    {/* LAYER 3 (z-30 / z-40): Crisp Matte-White Architectural Bag Front + Official SAMO Logo + Front Ribbon Handle */}
                    <svg
                      viewBox="0 0 94 34"
                      fill="none"
                      className="absolute top-[55px] left-0 w-[94px] h-[34px] z-40 overflow-visible"
                    >
                      <path
                        d="M30 31.5 C30 8, 64 8, 64 31.5"
                        stroke="#09090b"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                      />
                    </svg>

                    <div className="relative z-30 w-[90px] h-[89px] rounded-[3px] bg-white border border-zinc-200/95 shadow-[0_16px_34px_rgba(9,9,11,0.18),0_2px_6px_rgba(9,9,11,0.06)] overflow-hidden flex flex-col">
                      {/* Top folded paper turn-over cuff + matte-black handle eyelets */}
                      <div className="relative h-[13px] w-full border-b border-zinc-100 bg-gradient-to-b from-zinc-50 to-white shrink-0">
                        <span className="absolute top-[5.5px] left-[26px] w-[4px] h-[4px] rounded-full bg-zinc-950/90" />
                        <span className="absolute top-[5.5px] right-[26px] w-[4px] h-[4px] rounded-full bg-zinc-950/90" />
                      </div>

                      {/* Subtle left & right architectural paper gusset depth folds */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-0 w-[7px] bg-gradient-to-r from-zinc-200/60 via-zinc-100/20 to-transparent"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-0 w-[7px] bg-gradient-to-l from-zinc-200/60 via-zinc-100/20 to-transparent"
                      />

                      {/* Official SAMO Logo centered on the white front face */}
                      <div className="flex-1 flex items-center justify-center px-2.5 pb-1.5">
                        <img
                          src={SAMO_BAG_LOGO_URL}
                          alt="SAMO"
                          data-testid="runway-bag-drop-logo"
                          className="w-[74%] max-w-[62px] h-auto object-contain select-none pointer-events-none"
                        />
                      </div>

                      {/* Bottom structural crease */}
                      <div
                        aria-hidden="true"
                        className="h-[4px] w-full bg-gradient-to-t from-zinc-200/55 to-transparent shrink-0"
                      />
                    </div>
                  </div>

                  {/* Subtle Monochrome Confirmation Pill */}
                  <motion.div
                    initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 5, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={reducedMotion ? { duration: 0.1 } : { delay: 0.88, duration: 0.22 }}
                    className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-zinc-950 text-white shadow-sm font-mono-tabular text-[8.5px] font-medium uppercase tracking-[0.13em]"
                  >
                    <Check className="w-2.5 h-2.5" />
                    <span>
                      {bagDrop.itemCount > 1
                        ? `${bagDrop.itemCount} pieces added`
                        : 'Added to bag'}
                    </span>
                  </motion.div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </section>
  );
};
