import type {
  RunwayLook,
  RunwayMotionStyle,
  RunwayProductPin,
  RunwaySectionConfig,
} from '../types/runway.ts';

const RUNWAY_R2_BASE = 'https://images.samoweave.com/banners/runway';

export const DEFAULT_RUNWAY_CONFIG: RunwaySectionConfig = {
  // Hidden by default so you can preview privately via /home?runwayPreview=1
  // and flip Visible in /admin -> Runway whenever you are ready to launch!
  enabled: false,
  title: 'THE RUNWAY',
  subtitle: '',
  desktopStyle: 'ring',
  mobileStyle: 'ring',
  looks: [
    {
      id: 'look-button',
      title: 'The Tailored Edit',
      collectionTag: 'Trousers',
      modelImageUrl: `${RUNWAY_R2_BASE}/look-button.webp`,
      turnaroundVideoUrl: `${RUNWAY_R2_BASE}/look-button.mp4`,
      pins: [
        { id: 'p-bt1', productId: 'samo-w-132', x: 47, y: 58 },
      ],
    },
    {
      id: 'look-pinstripe',
      title: 'The Winter Edit',
      collectionTag: 'Jackets',
      modelImageUrl: `${RUNWAY_R2_BASE}/look-pinstripe.webp`,
      turnaroundVideoUrl: `${RUNWAY_R2_BASE}/look-pinstripe.mp4`,
      pins: [
        { id: 'p-ps1', productId: 'samo-w-018', x: 54, y: 11 },
        { id: 'p-ps2', productId: 'samo-w-002', x: 42, y: 31 },
        { id: 'p-ps3', productId: 'samo-w-133', x: 45, y: 64 },
      ],
    },
    {
      id: 'look-espresso',
      title: 'The Espresso Edit',
      collectionTag: 'Jackets',
      modelImageUrl: `${RUNWAY_R2_BASE}/look-espresso.webp`,
      turnaroundVideoUrl: `${RUNWAY_R2_BASE}/look-espresso.mp4`,
      pins: [
        { id: 'p-es1', productId: 'samo-w-003', x: 52, y: 29 },
        { id: 'p-es2', productId: 'samo-w-137', x: 47, y: 62 },
      ],
    },
    {
      id: 'look-navylined',
      title: 'The Contrast Edit',
      collectionTag: 'Jackets',
      modelImageUrl: `${RUNWAY_R2_BASE}/look-navylined.webp`,
      turnaroundVideoUrl: `${RUNWAY_R2_BASE}/look-navylined.mp4`,
      pins: [
        { id: 'p-nl1', productId: 'samo-w-002', x: 42, y: 28 },
        { id: 'p-nl2', productId: 'samo-w-152', x: 49, y: 60 },
      ],
    },
    {
      id: 'look-zebra',
      title: 'The Graphic Edit',
      collectionTag: 'Full Set',
      modelImageUrl: `${RUNWAY_R2_BASE}/look-zebra.webp`,
      turnaroundVideoUrl: `${RUNWAY_R2_BASE}/look-zebra.mp4`,
      pins: [
        { id: 'p-z1', productId: 'samo-w-129', x: 50, y: 27 },
        { id: 'p-z2', productId: 'samo-w-120', x: 48, y: 59 },
      ],
    },
    {
      id: 'look-olive',
      title: 'The Olive Edit',
      collectionTag: 'Trousers',
      modelImageUrl: `${RUNWAY_R2_BASE}/look-olive.webp`,
      turnaroundVideoUrl: `${RUNWAY_R2_BASE}/look-olive.mp4`,
      pins: [
        { id: 'p-ol1', productId: 'samo-w-167', x: 52, y: 62 },
      ],
    },
    {
      id: 'look-tweed',
      title: 'The Herringbone Edit',
      collectionTag: 'Trousers',
      modelImageUrl: `${RUNWAY_R2_BASE}/look-tweed.webp`,
      turnaroundVideoUrl: `${RUNWAY_R2_BASE}/look-tweed.mp4`,
      pins: [
        { id: 'p-tw1', productId: 'samo-w-054', x: 56, y: 58 },
      ],
    },
    {
      id: 'look-camel',
      title: 'The Cashmere Edit',
      collectionTag: 'Trench Coat',
      modelImageUrl: `${RUNWAY_R2_BASE}/look-camel.webp`,
      turnaroundVideoUrl: `${RUNWAY_R2_BASE}/look-camel.mp4`,
      pins: [
        { id: 'p-c1', productId: 'samo-w-170', x: 47, y: 42 },
      ],
    },
    {
      id: 'look-tangerines',
      title: 'The Lounge Edit',
      collectionTag: 'Comfy',
      modelImageUrl: `${RUNWAY_R2_BASE}/look-tangerines.webp`,
      turnaroundVideoUrl: `${RUNWAY_R2_BASE}/look-tangerines.mp4`,
      pins: [
        { id: 'p-t1', productId: 'samo-women-relaxed-tangerines-3345', x: 49, y: 46 },
      ],
    },
  ],
};

function isValidStyle(val: unknown): val is RunwayMotionStyle {
  return val === 'ring' || val === 'catwalk' || val === 'queue';
}

function sanitizePin(raw: unknown, idx: number): RunwayProductPin | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const productId = typeof obj.productId === 'string' ? obj.productId.trim() : '';
  if (!productId) return null;
  const xNum = Number(obj.x);
  const yNum = Number(obj.y);
  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `pin-${idx + 1}`,
    productId,
    x: Number.isFinite(xNum) ? Math.max(4, Math.min(96, Math.round(xNum))) : 50,
    y: Number.isFinite(yNum) ? Math.max(4, Math.min(96, Math.round(yNum))) : 50,
  };
}

function sanitizeLook(raw: unknown, idx: number): RunwayLook | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id =
    typeof obj.id === 'string' && obj.id.trim()
      ? obj.id.trim()
      : `look-${idx + 1}`;
  const title =
    typeof obj.title === 'string' && obj.title.trim()
      ? obj.title.trim()
      : `Look ${String(idx + 1).padStart(2, '0')}`;
  const modelImageUrl =
    typeof obj.modelImageUrl === 'string' ? obj.modelImageUrl.trim() : '';
  const turnaroundVideoUrl =
    typeof obj.turnaroundVideoUrl === 'string' && obj.turnaroundVideoUrl.trim()
      ? obj.turnaroundVideoUrl.trim()
      : undefined;
  const collectionTag =
    typeof obj.collectionTag === 'string' && obj.collectionTag.trim()
      ? obj.collectionTag.trim()
      : undefined;
  const rawPins = Array.isArray(obj.pins) ? obj.pins : [];
  const pins = rawPins
    .map((p, i) => sanitizePin(p, i))
    .filter((p): p is RunwayProductPin => Boolean(p))
    .slice(0, 4);

  return {
    id,
    title,
    ...(collectionTag ? { collectionTag } : {}),
    modelImageUrl,
    ...(turnaroundVideoUrl ? { turnaroundVideoUrl } : {}),
    pins,
  };
}

export function mergeRunwayConfig(
  stored: Partial<RunwaySectionConfig> | null | undefined
): RunwaySectionConfig {
  if (!stored || typeof stored !== 'object') {
    return DEFAULT_RUNWAY_CONFIG;
  }

  const sanitizedLooks = Array.isArray(stored.looks)
    ? stored.looks
        .map((l, i) => sanitizeLook(l, i))
        .filter((l): l is RunwayLook => Boolean(l))
    : [];

  return {
    enabled:
      typeof stored.enabled === 'boolean'
        ? stored.enabled
        : DEFAULT_RUNWAY_CONFIG.enabled,
    title:
      typeof stored.title === 'string' && stored.title.trim()
        ? stored.title.trim()
        : DEFAULT_RUNWAY_CONFIG.title,
    subtitle:
      typeof stored.subtitle === 'string'
        ? stored.subtitle
        : DEFAULT_RUNWAY_CONFIG.subtitle,
    desktopStyle: isValidStyle(stored.desktopStyle)
      ? stored.desktopStyle
      : DEFAULT_RUNWAY_CONFIG.desktopStyle,
    mobileStyle: isValidStyle(stored.mobileStyle)
      ? stored.mobileStyle
      : DEFAULT_RUNWAY_CONFIG.mobileStyle,
    looks: sanitizedLooks.length > 0 ? sanitizedLooks : DEFAULT_RUNWAY_CONFIG.looks,
  };
}
