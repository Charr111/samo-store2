export type RunwayMotionStyle = 'ring' | 'catwalk' | 'queue';

export interface RunwayProductPin {
  id: string;
  productId: string;
  /** Horizontal position in % (0 - 100) relative to the model figure frame */
  x: number;
  /** Vertical position in % (0 - 100) relative to the model figure frame */
  y: number;
}

export interface RunwayLook {
  id: string;
  title: string;
  collectionTag?: string;
  /** Transparent PNG/WebP full-body cutout (bottom-aligned feet recommended) */
  modelImageUrl: string;
  /** Optional 3-5s ping-pong studio .mp4 video (lazily warmed ONLY for active hero model) */
  turnaroundVideoUrl?: string;
  pins: RunwayProductPin[];
}

export interface RunwaySectionConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  desktopStyle: RunwayMotionStyle;
  mobileStyle: RunwayMotionStyle;
  looks: RunwayLook[];
}

/** Matches live SAMO ProductColorVariant in src/types/samo.ts */
export interface RunwayColorVariant {
  colorName: string;
  colorHex?: string;
  garmentCode?: string;
  imageUrl: string;
  galleryUrls?: string[];
  sizes: string[];
  sizeQuantities?: Record<string, number>;
}

/** Structurally assignable directly from live SAMO ProductItem with zero wrapper adapters */
export interface SamoProductItem {
  id: string;
  name: string;
  garmentCode?: string;
  category: string;
  department: 'women' | 'kids';
  price: number;
  discountType?: 'none' | 'percentage' | 'fixed';
  discountValue?: number;
  sizes: string[];
  sizeQuantities?: Record<string, number>;
  hasColors?: boolean;
  colorVariants?: RunwayColorVariant[];
  /** Legacy/fallback color labels */
  colors?: string[];
  isFullSet?: boolean;
  inStock: boolean;
  preorderEnabled?: boolean;
  hiddenFromStore?: boolean;
  imageUrl: string;
  galleryUrls?: string[];
  materials?: string[];
  material?: string;
  description?: string;
}

export interface RunwayCartItem {
  key: string;
  product: SamoProductItem;
  selectedSize: string;
  selectedColor?: string;
  selectedColorImage?: string;
  quantity: number;
}
