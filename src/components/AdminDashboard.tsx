import React, { useState, useRef, useMemo, useEffect } from 'react';
import { getAdminAuthHeaders } from '../lib/firebase';
import {
  Check,
  X,
  Plus,
  Minus,
  Trash2,
  ShieldCheck,
  LogOut,
  Package,
  FolderTree,
  ShoppingBag,
  Users,
  Cloud,
  ArrowLeft,
  Download,
  Search,
  Tag,
  Palette,
  BellRing,
  Layers,
  Image as ImageIcon,
  Upload,
  LayoutDashboard,
  Pencil,
  Film,
  Menu,
  Sparkles,
  RotateCcw,
  Eye,
  EyeOff,
  AlertTriangle,
  ChevronRight,
  ChevronDown,
  Sun,
  Moon,
  Mail,
  ArrowUp,
  ArrowDown,
  Globe,
  Phone,
  Ruler,
} from 'lucide-react';
import {
  AdminNotificationSyncState,
  AdminRecord,
  CategoryBannerConfig,
  CategoryItem,
  Department,
  DiscountType,
  FullSetSubItem,
  NewsletterPopupConfig,
  NewsletterSubscriber,
  OrderItem,
  OrderStatus,
  PreorderItem,
  PreorderStatus,
  ProductColorVariant,
  ProductItem,
  PromoCodeItem,
  RoutePath,
  SeoConfigState,
  SiteBannersConfig,
  SizeGuideConfig,
  SizeGuideId,
  SizeGuideTable,
  SizeType,
  StyleType,
} from '../types/samo';
import {
  buildDefaultCategoryBannerForCategory,
  buildDefaultSiteBanners,
  buildSizeQuantitiesMap,
  cleanGarmentCode,
  CM_SIZES,
  createSafeSlug,
  DEFAULT_NEWSLETTER_POPUP_CONFIG,
  DUAL_LETTER_SIZES,
  filterOrdersByQuery,
  formatGarmentCodeRef,
  getCategoryBannerKey,
  getColorSwatchHex,
  getCategoriesByDepartment,
  getDefaultSizesForType,
  getEffectiveProductPrice,
  getSizeQuantity,
  isAuthorizedAdminEmail,
  isBagCategory,
  LETTER_SIZES,
  mergeColorsList,
  mergeMaterialsList,
  MONTHS_SIZES,
  normalizeHomeWomenCategoryTile,
  normalizeKidsCategoryName,
  normalizeSizeEntry,
  NUMERIC_SIZES,
  resolvePieceGarmentCode,
  resolveProductGarmentCode,
  sumSizeQuantities,
  syncProductFromColorVariants,
  YEARS_SIZES,
} from '../utils/catalogLogic';
import {
  generateCatalogSeoSnapshot,
  LUXURY_FASHION_CORE_KEYWORDS,
} from '../utils/seoLogic';
import {
  DEFAULT_SIZE_GUIDE_CONFIG,
  inferDefaultSizeGuidesForCategory,
  mergeSizeGuideConfig,
} from '../utils/sizeGuideLogic';
import { ProductImage } from './ProductImage';
import { CategoryBannerMedia } from './CategoryBannerMedia';
import { CategoryBannerVideoControls } from './CategoryBannerVideoControls';
import { AdminConfirmModal } from './AdminConfirmModal';
import { AdminTheEditSection } from './AdminTheEditSection';
import { DEFAULT_RUNWAY_CONFIG } from '../utils/runwayDefaults';
import { uploadRunwayCutoutToR2 } from '../utils/runwayImageShrink';
const AdminRunwaySection = React.lazy(() =>
  import('./AdminRunwaySection').then((mod) => ({
    default: mod.AdminRunwaySection,
  }))
);
import {
  compressAndUploadEmailBannerJpg,
  deleteMediaFromR2,
  getShrinkUploadsEnabled,
  ImageCompressionOptions,
  setShrinkUploadsEnabled,
  uploadCompressedImageToR2,
  uploadVideoFileToR2,
} from '../utils/imageCompression';
import { User } from 'firebase/auth';

const DEFAULT_HERO_VIDEO_URL =
  'https://images.samoweave.com/banners/1795978208453-a7iemd-1795978203470-samo-weave-hero-video.mp4';

function cleanupReplacedHeroVideo(
  oldUrl: string | undefined,
  keepUrls: Array<string | undefined>
): void {
  const cleanOld = typeof oldUrl === 'string' ? oldUrl.trim() : '';
  if (!cleanOld || cleanOld === DEFAULT_HERO_VIDEO_URL) return;
  const keepSet = new Set(
    keepUrls
      .map((u) => (typeof u === 'string' ? u.trim() : ''))
      .filter(Boolean)
  );
  if (keepSet.has(cleanOld)) return;
  deleteMediaFromR2(cleanOld).catch(() => {});
}

interface R2ImageUploadButtonProps {
  onUploaded: (url: string) => void;
  ariaLabel: string;
  compact?: boolean;
  label?: string;
  compressionOptions?: ImageCompressionOptions;
  previousUrlToCleanup?: string;
}

export const R2ImageUploadButton: React.FC<R2ImageUploadButtonProps> = ({
  onUploaded,
  ariaLabel,
  compact = false,
  label = 'Upload Photo',
  compressionOptions,
  previousUrlToCleanup,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const prevClean =
        typeof previousUrlToCleanup === 'string'
          ? previousUrlToCleanup.trim()
          : '';
      const result = await uploadCompressedImageToR2(file, compressionOptions);
      onUploaded(result.url);
      if (prevClean && prevClean !== result.url) {
        deleteMediaFromR2(prevClean).catch(() => {});
      }
      if (result.wasShrunk) {
        setStatusMessage(
          `✓ Shrunk ${result.reductionPercent}% (${result.originalSizeKB} KB → ${result.compressedSizeKB} KB)`
        );
      } else {
        setStatusMessage(
          `✓ Uploaded Original (${result.compressedSizeKB} KB — Shrink Off)`
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to upload photo.';
      setErrorMessage(msg);
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const shrinkActive = getShrinkUploadsEnabled();

  return (
    <div className="inline-flex flex-col items-end shrink-0">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp"
        onChange={handleFileChange}
        aria-label={`${ariaLabel} File Input`}
        className="hidden"
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => fileInputRef.current?.click()}
        aria-label={ariaLabel}
        className={`${
          compact ? 'px-2.5 py-1.5 text-[10px]' : 'px-3 py-2 text-[11px]'
        } bg-white text-zinc-950 font-bold uppercase tracking-wider rounded-lg hover:bg-zinc-200 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 shadow-sm`}
      >
        <Upload className="w-3.5 h-3.5 shrink-0" />
        <span>
          {uploading
            ? shrinkActive
              ? 'Shrinking & Uploading...'
              : 'Uploading Original...'
            : label}
        </span>
      </button>
      {statusMessage && (
        <span className="text-[10px] font-mono-tabular font-bold text-emerald-400 mt-1">
          {statusMessage}
        </span>
      )}
      {errorMessage && (
        <span className="text-[10px] font-semibold text-red-400 mt-1 max-w-[220px] text-right">
          {errorMessage}
        </span>
      )}
    </div>
  );
};

export const DESKTOP_BANNER_COMPRESSION_OPTIONS: ImageCompressionOptions = {
  maxWidth: 2560,
  maxHeight: 1600,
};

async function captureVideoFirstFrameAsPosterFile(
  videoFile: File
): Promise<File | null> {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return null;
  }

  let objectUrl: string | null = null;
  let video: HTMLVideoElement | null = null;

  try {
    objectUrl = URL.createObjectURL(videoFile);
    const v = document.createElement('video');
    video = v;
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = objectUrl;

    return await new Promise<File | null>((resolve) => {
      let settled = false;
      let captured = false;
      let seekTimer: number | null = null;

      const finish = (file: File | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(overallTimer);
        if (seekTimer !== null) {
          window.clearTimeout(seekTimer);
          seekTimer = null;
        }
        v.removeEventListener('loadeddata', onLoadedData);
        v.removeEventListener('seeked', onSeeked);
        v.removeEventListener('error', onError);
        resolve(file);
      };

      const overallTimer = window.setTimeout(() => finish(null), 4000);

      const captureFrame = () => {
        if (captured || settled) return;
        captured = true;
        if (seekTimer !== null) {
          window.clearTimeout(seekTimer);
          seekTimer = null;
        }
        try {
          const srcW = v.videoWidth;
          const srcH = v.videoHeight;
          if (!srcW || !srcH) {
            finish(null);
            return;
          }
          const maxDim = 1280;
          const longest = Math.max(srcW, srcH);
          const scale = longest > maxDim ? maxDim / longest : 1;
          const targetW = Math.max(1, Math.round(srcW * scale));
          const targetH = Math.max(1, Math.round(srcH * scale));

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            finish(null);
            return;
          }
          ctx.drawImage(v, 0, 0, targetW, targetH);

          const toPosterFile = (blob: Blob | null) => {
            if (!blob) {
              finish(null);
              return;
            }
            finish(
              new File([blob], 'hero-poster.webp', {
                type: blob.type || 'image/webp',
              })
            );
          };

          canvas.toBlob(
            (webpBlob) => {
              if (webpBlob) {
                toPosterFile(webpBlob);
                return;
              }
              canvas.toBlob((jpegBlob) => toPosterFile(jpegBlob), 'image/jpeg', 0.8);
            },
            'image/webp',
            0.8
          );
        } catch {
          finish(null);
        }
      };

      const onSeeked = () => {
        captureFrame();
      };

      const onLoadedData = () => {
        if (settled) return;
        const duration = v.duration;
        if (Number.isFinite(duration) && duration > 0.1) {
          const targetTime = Math.min(0.08, duration * 0.02);
          if (targetTime > 0 && Math.abs(v.currentTime - targetTime) > 0.001) {
            v.addEventListener('seeked', onSeeked, { once: true });
            seekTimer = window.setTimeout(() => captureFrame(), 800);
            try {
              v.currentTime = targetTime;
              return;
            } catch {
              captureFrame();
              return;
            }
          }
        }
        captureFrame();
      };

      const onError = () => {
        finish(null);
      };

      v.addEventListener('loadeddata', onLoadedData, { once: true });
      v.addEventListener('error', onError, { once: true });
      try {
        v.load();
      } catch {
        // Some browsers auto-load on src assignment
      }
    });
  } catch {
    return null;
  } finally {
    if (video) {
      try {
        video.pause();
        video.src = '';
        video.load();
      } catch {
        // Ignore cleanup errors
      }
    }
    if (objectUrl) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

interface R2VideoUploadButtonProps {
  onUploaded: (url: string, posterUrl?: string) => void;
  ariaLabel: string;
  label?: string;
}

const R2VideoUploadButton: React.FC<R2VideoUploadButtonProps> = ({
  onUploaded,
  ariaLabel,
  label = 'Upload Video',
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const result = await uploadVideoFileToR2(file);
      let posterUrl: string | undefined;
      try {
        const posterFile = await captureVideoFirstFrameAsPosterFile(file);
        if (posterFile) {
          const uploadedPoster = await uploadCompressedImageToR2(posterFile, {
            maxWidth: 1280,
            maxHeight: 1280,
            quality: 0.8,
            forceShrink: true,
          });
          posterUrl = uploadedPoster.url;
        }
      } catch {
        // Best-effort poster generation; never block video upload
      }
      onUploaded(result.url, posterUrl);
      setStatusMessage(
        posterUrl
          ? `✓ Uploaded Video (${result.sizeKB} KB) + Instant Poster`
          : `✓ Uploaded Video (${result.sizeKB} KB)`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to upload video.';
      setErrorMessage(msg);
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="inline-flex flex-col items-end shrink-0">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,.mp4,.webm,.mov,.hevc,.m4v"
        onChange={handleFileChange}
        aria-label={`${ariaLabel} File Input`}
        className="hidden"
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => fileInputRef.current?.click()}
        aria-label={ariaLabel}
        className="px-3 py-2 text-[11px] bg-white text-zinc-950 font-bold uppercase tracking-wider rounded-lg hover:bg-zinc-200 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5"
      >
        <Film className="w-3.5 h-3.5 shrink-0" />
        <span>{uploading ? 'Uploading Video...' : label}</span>
      </button>
      {statusMessage && (
        <span className="text-[10px] font-mono-tabular font-bold text-emerald-400 mt-1">
          {statusMessage}
        </span>
      )}
      {errorMessage && (
        <span className="text-[10px] font-semibold text-red-400 mt-1 max-w-[220px] text-right">
          {errorMessage}
        </span>
      )}
    </div>
  );
};

interface R2EmailBannerJpgUploadButtonProps {
  onUploaded: (url: string) => void;
  ariaLabel: string;
  label?: string;
}

const R2EmailBannerJpgUploadButton: React.FC<R2EmailBannerJpgUploadButtonProps> = ({
  onUploaded,
  ariaLabel,
  label = 'Upload Email Banner (.JPG)',
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const result = await compressAndUploadEmailBannerJpg(file);
      onUploaded(result.url);
      setStatusMessage(
        `✓ Email-Safe JPG (${result.width}×${result.height}px · ${result.compressedSizeKB} KB)`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to upload email banner.';
      setErrorMessage(msg);
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="inline-flex flex-col items-end shrink-0">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp"
        onChange={handleFileChange}
        aria-label={`${ariaLabel} File Input`}
        className="hidden"
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => fileInputRef.current?.click()}
        aria-label={ariaLabel}
        className="px-3.5 py-2 text-[11px] bg-white text-zinc-950 font-bold uppercase tracking-wider rounded-lg hover:bg-zinc-200 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 shadow-sm"
      >
        <Upload className="w-3.5 h-3.5 shrink-0" />
        <span>
          {uploading ? 'Converting to Email JPG & Uploading...' : label}
        </span>
      </button>
      {statusMessage && (
        <span className="text-[10px] font-mono-tabular font-bold text-emerald-400 mt-1">
          {statusMessage}
        </span>
      )}
      {errorMessage && (
        <span className="text-[10px] font-semibold text-red-400 mt-1 max-w-[240px] text-right">
          {errorMessage}
        </span>
      )}
    </div>
  );
};

interface DraftColorConfig {
  colorName: string;
  colorHex?: string;
  garmentCode?: string;
  imageUrl: string;
  galleryUrls?: string[];
  sizeType: SizeType;
  sizes: string[];
  rawQuantities: Record<string, string>;
  customSizeInput: string;
}

const LUXURY_PALETTE_SWATCHES: ReadonlyArray<{ name: string; hex: string }> = [
  { name: 'Black', hex: '#111113' },
  { name: 'Brown', hex: '#4A2C1D' },
  { name: 'Burgundy', hex: '#5E131D' },
  { name: 'Ivory', hex: '#F4F1EA' },
  { name: 'Camel', hex: '#B88B58' },
  { name: 'Olive', hex: '#3F4D34' },
  { name: 'Midnight Navy', hex: '#172554' },
  { name: 'Warm Taupe', hex: '#8B7D70' },
  { name: 'Cognac', hex: '#7C3F23' },
  { name: 'Charcoal', hex: '#27272A' },
  { name: 'Slate Grey', hex: '#71717A' },
  { name: 'Blush Pink', hex: '#D8B4BB' },
  { name: 'Crimson Red', hex: '#991B1B' },
  { name: 'Emerald Green', hex: '#14532D' },
  { name: 'Brushed Gold', hex: '#C5A059' },
  { name: 'Silver', hex: '#A1A1AA' },
];

type AdminSectionTab =
  | 'dashboard'
  | 'items'
  | 'categories'
  | 'banners'
  | 'runway'
  | 'orders'
  | 'preorders'
  | 'promos'
  | 'newsletter'
  | 'seo'
  | 'admins'
  | 'size_guides'
  | 'toggles';

interface AdminDashboardProps {
  currentUser: User | null;
  adminAuthStatus?: 'idle' | 'checking' | 'authorized' | 'denied' | 'error';
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onNavigateHome: (route: RoutePath) => void;
  categories: CategoryItem[];
  products: ProductItem[];
  promoCodes: PromoCodeItem[];
  customMaterials: string[];
  deletedMaterials?: string[];
  customColors: string[];
  orders: OrderItem[];
  preorders: PreorderItem[];
  admins: AdminRecord[];
  newsletterSubscribers?: NewsletterSubscriber[];
  onDeleteNewsletterSubscriber?: (id: string) => Promise<void>;
  newsletterPopupConfig?: NewsletterPopupConfig;
  onUpdateNewsletterPopupConfig?: (
    nextConfig: NewsletterPopupConfig
  ) => Promise<void>;
  seoConfig?: SeoConfigState | null;
  onRefreshSeoMetadata?: (
    customKeywords?: string[]
  ) => Promise<SeoConfigState | void>;
  sizeGuideConfig?: SizeGuideConfig;
  onUpdateSizeGuideConfig?: (
    nextConfig: SizeGuideConfig
  ) => Promise<void> | void;
  siteBanners: SiteBannersConfig;
  onUpdateSiteBanners: (nextBanners: SiteBannersConfig) => Promise<void>;
  onToggleProductStock: (
    productId: string,
    nextInStock: boolean
  ) => Promise<void>;
  onToggleProductVisibility?: (
    productId: string,
    nextVisible: boolean
  ) => Promise<void> | void;
  onAddCategory: (cat: Omit<CategoryItem, 'id'>) => Promise<void>;
  onUpdateCategory: (
    categoryId: string,
    newName: string,
    newDescription?: string,
    newSortOrder?: number,
    sizeGuides?: ('tops_guide' | 'trousers_guide')[]
  ) => Promise<void>;
  onUpdateCategorySortOrder?: (
    categoryId: string,
    newSortOrder: number
  ) => Promise<void>;
  onMoveCategoryOrder?: (
    department: Department,
    categoryId: string,
    direction: 'up' | 'down'
  ) => Promise<void>;
  onRenumberDepartmentCategories?: (department: Department) => Promise<void>;
  onToggleCategoryActive?: (
    categoryId: string,
    nextActive: boolean
  ) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onAddProduct: (prod: Omit<ProductItem, 'id'>) => Promise<void>;
  onUpdateProductSizeQuantity: (
    productId: string,
    size: string,
    nextQuantity: number
  ) => Promise<void>;
  onUpdateProductColorVariants: (
    productId: string,
    hasColors: boolean,
    colorVariants: ProductColorVariant[]
  ) => Promise<void>;
  onUpdateProductMeta: (
    productId: string,
    updates: Partial<ProductItem>
  ) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
  onAddPromoCode: (promo: Omit<PromoCodeItem, 'id'>) => Promise<void>;
  onDeletePromoCode: (id: string) => Promise<void>;
  onAddCustomMaterial: (materialName: string) => Promise<void>;
  onDeleteMaterial?: (materialName: string) => Promise<void>;
  onAddCustomColor: (colorName: string) => Promise<void>;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onConfirmOrderPayment?: (orderId: string) => Promise<void>;
  onDeleteOrder: (orderId: string) => Promise<void>;
  autoAcceptOrders: boolean;
  onToggleAutoAcceptOrders: (nextEnabled: boolean) => Promise<void>;
  codEnabled?: boolean;
  onToggleCodEnabled?: (nextEnabled: boolean) => Promise<void>;
  showLowStockCount?: boolean;
  onToggleShowLowStockCount?: (nextEnabled: boolean) => Promise<void>;
  shrinkUploadsEnabled?: boolean;
  onToggleShrinkUploads?: (nextEnabled: boolean) => Promise<void> | void;
  onUpdatePreorderStatus: (
    preorderId: string,
    status: PreorderStatus
  ) => Promise<void>;
  onDeletePreorder: (preorderId: string) => Promise<void>;
  onAddAdminByEmail: (email: string) => Promise<void>;
  onRemoveAdminByEmail: (email: string) => Promise<void>;
  adminNotificationState?: AdminNotificationSyncState;
  onUpdateAdminNotificationState?: (
    nextState: AdminNotificationSyncState
  ) => Promise<void> | void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  adminAuthStatus = 'idle',
  onGoogleSignIn,
  onSignOut,
  onNavigateHome,
  categories,
  products,
  promoCodes,
  customMaterials,
  deletedMaterials = [],
  customColors,
  orders,
  preorders,
  admins,
  newsletterSubscribers = [],
  onDeleteNewsletterSubscriber,
  newsletterPopupConfig = DEFAULT_NEWSLETTER_POPUP_CONFIG,
  onUpdateNewsletterPopupConfig,
  seoConfig,
  onRefreshSeoMetadata,
  sizeGuideConfig = DEFAULT_SIZE_GUIDE_CONFIG,
  onUpdateSizeGuideConfig,
  siteBanners,
  onUpdateSiteBanners,
  onToggleProductStock,
  onToggleProductVisibility,
  onAddCategory,
  onUpdateCategory,
  onUpdateCategorySortOrder,
  onMoveCategoryOrder,
  onRenumberDepartmentCategories,
  onToggleCategoryActive,
  onDeleteCategory,
  onAddProduct,
  onUpdateProductSizeQuantity,
  onUpdateProductColorVariants,
  onUpdateProductMeta,
  onDeleteProduct,
  onAddPromoCode,
  onDeletePromoCode,
  onAddCustomMaterial,
  onDeleteMaterial,
  onAddCustomColor,
  onUpdateOrderStatus,
  onConfirmOrderPayment,
  onDeleteOrder,
  autoAcceptOrders,
  onToggleAutoAcceptOrders,
  codEnabled = false,
  onToggleCodEnabled,
  showLowStockCount = false,
  onToggleShowLowStockCount,
  shrinkUploadsEnabled: shrinkUploadsEnabledProp,
  onToggleShrinkUploads,
  onUpdatePreorderStatus,
  onDeletePreorder,
  onAddAdminByEmail,
  onRemoveAdminByEmail,
  adminNotificationState,
  onUpdateAdminNotificationState,
}) => {
  const [activeTab, setActiveTab] = useState<AdminSectionTab>('dashboard');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [isQuickCategoriesOpen, setIsQuickCategoriesOpen] = useState(false);
  const [isQuickProductsOpen, setIsQuickProductsOpen] = useState(false);
  const [isPendingOrdersOpen, setIsPendingOrdersOpen] = useState(false);
  const adminTheme = 'dark' as const;

  useEffect(() => {
    try {
      localStorage.setItem('samo_admin_theme_v1', 'dark');
    } catch {}
  }, []);

  // Toggle ON/OFF for Auto-Shrink Image Upload (Synced with Firebase & R2 Catalog)
  const [shrinkUploadsEnabled, setShrinkUploadsState] = useState<boolean>(() =>
    typeof shrinkUploadsEnabledProp === 'boolean'
      ? shrinkUploadsEnabledProp
      : getShrinkUploadsEnabled()
  );

  useEffect(() => {
    if (typeof shrinkUploadsEnabledProp === 'boolean') {
      setShrinkUploadsState(shrinkUploadsEnabledProp);
      setShrinkUploadsEnabled(shrinkUploadsEnabledProp);
    }
  }, [shrinkUploadsEnabledProp]);

  const handleToggleShrinkUploads = () => {
    const next = !shrinkUploadsEnabled;
    setShrinkUploadsState(next);
    setShrinkUploadsEnabled(next);
    if (onToggleShrinkUploads) {
      onToggleShrinkUploads(next);
    }
    setItemFeedback(
      next
        ? 'Auto-Shrink Image Upload turned ON (photos will shrink by 60%–70%, e.g. 2 MB → 500–800 KB).'
        : 'Auto-Shrink Image Upload turned OFF (photos will upload at original full quality).'
    );
  };

  // Dashboard & Product List Filtering States
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [productStockFilter, setProductStockFilter] = useState<
    'all' | 'out-of-stock'
  >('all');
  const [selectedQuickCategory, setSelectedQuickCategory] =
    useState<string>('all');
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<
    Department | 'all'
  >('all');

  // Modals State: Add Product, Add Category, Edit Category, Edit Product, Delete Product/Image/Category Confirmations
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(
    null
  );
  const [editCatName, setEditCatName] = useState('');
  const [editCatDesc, setEditCatDesc] = useState('');
  const [editCatSizeGuides, setEditCatSizeGuides] = useState<SizeGuideId[]>([]);
  const [newCatSizeGuides, setNewCatSizeGuides] = useState<SizeGuideId[]>([
    'tops_guide',
  ]);

  // Size Guides Management State
  const [activeSizeGuideSubTab, setActiveSizeGuideSubTab] = useState<
    'tops_guide' | 'trousers_guide' | 'fit_note'
  >('tops_guide');
  const [sizeGuideFeedback, setSizeGuideFeedback] = useState<string>('');
  const [newColumnInput, setNewColumnInput] = useState<string>('');
  const [categoryPendingDelete, setCategoryPendingDelete] =
    useState<CategoryItem | null>(null);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editingProductDraft, setEditingProductDraft] =
    useState<ProductItem | null>(null);
  const [editProdCustomSizeInput, setEditProdCustomSizeInput] = useState('');
  const [editProdNewMaterialInput, setEditProdNewMaterialInput] = useState('');
  const [editProdPriceInputs, setEditProdPriceInputs] = useState<
    Record<string, string>
  >({});
  const [editProdGarmentInputs, setEditProdGarmentInputs] = useState<
    Record<string, string>
  >({});
  const [editVariantGarmentInputs, setEditVariantGarmentInputs] = useState<
    Record<string, string>
  >({});
  const [editProdDiscountInputs, setEditProdDiscountInputs] = useState<
    Record<string, string>
  >({});
  const [productPendingDelete, setProductPendingDelete] =
    useState<ProductItem | null>(null);
  const [productPendingSave, setProductPendingSave] =
    useState<ProductItem | null>(null);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [saveProductModalError, setSaveProductModalError] = useState('');
  const [discardDraftConfirmOpen, setDiscardDraftConfirmOpen] =
    useState<boolean>(false);
  const [draftUploadedR2Urls, setDraftUploadedR2Urls] = useState<string[]>([]);
  const [orderPendingDelete, setOrderPendingDelete] =
    useState<OrderItem | null>(null);
  const [promoPendingDelete, setPromoPendingDelete] =
    useState<PromoCodeItem | null>(null);
  const [materialPendingDelete, setMaterialPendingDelete] =
    useState<string | null>(null);
  const [editMaterialsOpen, setEditMaterialsOpen] = useState<boolean>(false);
  const [imagePendingDelete, setImagePendingDelete] = useState<{
    label: string;
    imageUrl: string;
    skipImmediateR2Delete?: boolean;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [videoPendingDelete, setVideoPendingDelete] = useState<{
    label: string;
    description: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [adminConfirmAction, setAdminConfirmAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);

  const [authError, setAuthError] = useState<string>('');
  const [orderSearchQuery, setOrderSearchQuery] = useState<string>('');
  const [bannerFeedback, setBannerFeedback] = useState<string>('');
  const [testEmailRecipient, setTestEmailRecipient] = useState<string>(
    () =>
      currentUser?.email ||
      siteBanners.orderEmailBccAddress ||
      'orders@samoweave.com'
  );
  const [testEmailSending, setTestEmailSending] = useState<boolean>(false);
  const [testEmailStatus, setTestEmailStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [newsletterSearchQuery, setNewsletterSearchQuery] = useState<string>('');
  const [copiedNewsletter, setCopiedNewsletter] = useState<boolean>(false);

  // Create Product Form State
  const [itemName, setItemName] = useState('');
  const [itemGarmentCode, setItemGarmentCode] = useState('');
  const [itemDept, setItemDept] = useState<Department>('women');
  const [itemCategory, setItemCategory] = useState<string>(
    () =>
      getCategoriesByDepartment(categories, 'women').find(
        (c) => c.active !== false
      )?.name || 'Jackets'
  );
  const [itemStyle, setItemStyle] = useState<StyleType>('Fine Leather');
  const [itemPrice, setItemPrice] = useState('1290');
  const [itemDiscountType, setItemDiscountType] =
    useState<DiscountType>('none');
  const [itemDiscountValue, setItemDiscountValue] = useState('');
  const [itemIsNewArrival, setItemIsNewArrival] = useState<boolean>(true);
  const [itemShowInHomeNewArrivals, setItemShowInHomeNewArrivals] =
    useState<boolean>(true);
  const [itemHomeNewArrivalsOrder, setItemHomeNewArrivalsOrder] =
    useState<string>('');
  const [itemIsHomeCategoryCover, setItemIsHomeCategoryCover] =
    useState<boolean>(false);
  const [itemShowInHomeBags, setItemShowInHomeBags] = useState<boolean>(true);
  const [itemHomeBagsOrder, setItemHomeBagsOrder] = useState<string>('');
  const [itemIsFullSet, setItemIsFullSet] = useState<boolean>(false);
  const [linkTwoSetPieces, setLinkTwoSetPieces] = useState<boolean>(false);

  // Up to 4 Image URLs for the product
  const [itemUrl, setItemUrl] = useState('');
  const [itemUrl2, setItemUrl2] = useState('');
  const [itemUrl3, setItemUrl3] = useState('');
  const [itemUrl4, setItemUrl4] = useState('');

  // Single-product Size & Quantity State
  const [itemSizeType, setItemSizeType] = useState<SizeType>('letter');
  const [selectedSizes, setSelectedSizes] = useState<string[]>([
    'XS',
    'S',
    'M',
    'L',
  ]);
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [perSizeRawQuantities, setPerSizeRawQuantities] = useState<
    Record<string, string>
  >({});

  // Multi-Color Variant State for New Product
  const [itemHasColors, setItemHasColors] = useState<boolean>(false);
  const [draftColors, setDraftColors] = useState<DraftColorConfig[]>([]);
  const [newColorInput, setNewColorInput] = useState('');
  const [newColorHexInput, setNewColorHexInput] = useState('#3F4D34');
  const [customColorHexMap, setCustomColorHexMap] = useState<
    Record<string, string>
  >({});

  // Full Set 2-Piece or 3-Piece Builder State
  const [setPiece1ProductId, setSetPiece1ProductId] = useState<string>('');
  const [setPiece1Search, setSetPiece1Search] = useState<string>('');
  const [setPiece1Label, setSetPiece1Label] = useState<string>('Top / Jacket');
  const [setPiece1SizeType, setSetPiece1SizeType] =
    useState<SizeType>('letter');
  const [setPiece1Sizes, setSetPiece1Sizes] = useState<string[]>([
    'XS',
    'S',
    'M',
    'L',
  ]);
  const [setPiece1Colors, setSetPiece1Colors] = useState<string[]>([]);
  const [setPiece1Category, setSetPiece1Category] = useState<string>('');

  const [setPiece2ProductId, setSetPiece2ProductId] = useState<string>('');
  const [setPiece2Search, setSetPiece2Search] = useState<string>('');
  const [setPiece2Label, setSetPiece2Label] = useState<string>(
    'Bottom / Trousers'
  );
  const [setPiece2SizeType, setSetPiece2SizeType] =
    useState<SizeType>('numeric');
  const [setPiece2Sizes, setSetPiece2Sizes] = useState<string[]>([
    '36',
    '38',
    '40',
    '42',
  ]);
  const [setPiece2Colors, setSetPiece2Colors] = useState<string[]>([]);
  const [setPiece2Category, setSetPiece2Category] = useState<string>('');

  const [hasThirdSetPiece, setHasThirdSetPiece] = useState<boolean>(false);
  const [setPiece3ProductId, setSetPiece3ProductId] = useState<string>('');
  const [setPiece3Label, setSetPiece3Label] = useState<string>('Third Piece');
  const [setPiece3SizeType, setSetPiece3SizeType] =
    useState<SizeType>('letter');
  const [setPiece3Sizes, setSetPiece3Sizes] = useState<string[]>([
    'XS',
    'S',
    'M',
    'L',
  ]);
  const [setPiece3Colors, setSetPiece3Colors] = useState<string[]>([]);
  const [setPiece3Category, setSetPiece3Category] = useState<string>('');

  // Custom Dual-Letter, Months & Years Presets Added by Admin
  const [customDualLetterSizes, setCustomDualLetterSizes] = useState<string[]>(
    []
  );
  const [customMonthsSizes, setCustomMonthsSizes] = useState<string[]>([]);
  const [customYearsSizes, setCustomYearsSizes] = useState<string[]>([]);

  // Existing Catalog Item Custom Color / Size Input State
  const [catalogCustomColorInputs, setCatalogCustomColorInputs] = useState<
    Record<string, string>
  >({});
  const [catalogCustomColorHexInputs, setCatalogCustomColorHexInputs] =
    useState<Record<string, string>>({});
  const [catalogCustomSizeInputs, setCatalogCustomSizeInputs] = useState<
    Record<string, string>
  >({});

  const [itemHasMaterials, setItemHasMaterials] = useState<boolean>(false);
  const [selectedMaterials, setSelectedMaterials] = useState<string[]>([
    'Cow Leather',
  ]);
  const [newMaterialInput, setNewMaterialInput] = useState('');
  const [itemDescription, setItemDescription] = useState('');
  const [itemFeedback, setItemFeedback] = useState('');

  // Promo Code Form State
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoType, setNewPromoType] = useState<'percentage' | 'fixed'>(
    'percentage'
  );
  const [newPromoValue, setNewPromoValue] = useState('15');
  const [newPromoMaxUsesPerEmail, setNewPromoMaxUsesPerEmail] =
    useState<string>('1');
  const [promoFeedback, setPromoFeedback] = useState('');

  // Add Category Form State
  const [newCatName, setNewCatName] = useState('');
  const [newCatDept, setNewCatDept] = useState<Department>('women');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatOrderInput, setNewCatOrderInput] = useState<string>('');
  const [catFeedback, setCatFeedback] = useState('');
  const [categoryAdminDeptView, setCategoryAdminDeptView] = useState<
    'all' | 'women' | 'kids'
  >('all');
  const [catOrderDrafts, setCatOrderDrafts] = useState<Record<string, string>>(
    {}
  );
  const [editCatOrderInput, setEditCatOrderInput] = useState<string>('');
  const [seoRefreshing, setSeoRefreshing] = useState<boolean>(false);

  // Newsletter Pop-Up Local Draft State (prevents cursor jumping, deleted text reappearing, and 045 leading zeros)
  const [popupDelayDraft, setPopupDelayDraft] = useState<string>(
    String(newsletterPopupConfig.delaySeconds ?? 10)
  );
  const [popupMaxPerDayDraft, setPopupMaxPerDayDraft] = useState<string>(
    String(newsletterPopupConfig.maxTimesPerDay ?? 2)
  );
  const [popupPromoCodeDraft, setPopupPromoCodeDraft] = useState<string>(
    newsletterPopupConfig.promoCode || 'SAMO10'
  );
  const [popupButtonDraft, setPopupButtonDraft] = useState<string>(
    newsletterPopupConfig.buttonText ?? 'Unlock your code'
  );
  const [popupTitleDraft, setPopupTitleDraft] = useState<string>(
    (newsletterPopupConfig.title ?? 'Subscribe to Samo').replace(/Samo Weave/gi, 'Samo')
  );
  const [popupSubtitleDraft, setPopupSubtitleDraft] = useState<string>(
    newsletterPopupConfig.subtitle ??
      'Enter your email or phone number to receive early access to new arrivals, latest offers, and seasonal sales.'
  );
  const popupUserEditedRef = React.useRef<boolean>(false);

  useEffect(() => {
    if (!popupUserEditedRef.current) {
      setPopupDelayDraft(String(newsletterPopupConfig.delaySeconds ?? 10));
      setPopupMaxPerDayDraft(String(newsletterPopupConfig.maxTimesPerDay ?? 2));
      setPopupPromoCodeDraft(newsletterPopupConfig.promoCode || 'SAMO10');
      setPopupButtonDraft(
        newsletterPopupConfig.buttonText ?? 'Unlock your code'
      );
      setPopupTitleDraft(
        (newsletterPopupConfig.title ?? 'Subscribe to Samo').replace(/Samo Weave/gi, 'Samo')
      );
      setPopupSubtitleDraft(
        newsletterPopupConfig.subtitle ??
          'Enter your email or phone number to receive early access to new arrivals, latest offers, and seasonal sales.'
      );
    }
  }, [newsletterPopupConfig]);

  const commitNewsletterPopupDraft = async (
    overrides?: Partial<NewsletterPopupConfig>
  ) => {
    const parsedDelay =
      popupDelayDraft.trim() === ''
        ? 0
        : Math.max(0, Math.min(300, Number(popupDelayDraft)));
    const parsedMaxPerDay =
      popupMaxPerDayDraft.trim() === ''
        ? 1
        : Math.max(1, Math.min(50, Number(popupMaxPerDayDraft)));
    const cleanDelay = Number.isFinite(parsedDelay) ? parsedDelay : 10;
    const cleanMax = Number.isFinite(parsedMaxPerDay) ? parsedMaxPerDay : 2;

    if (popupDelayDraft.trim() === '') {
      setPopupDelayDraft(String(cleanDelay));
    }
    if (popupMaxPerDayDraft.trim() === '') {
      setPopupMaxPerDayDraft(String(cleanMax));
    }

    const nextCfg: NewsletterPopupConfig = {
      ...newsletterPopupConfig,
      kicker: '',
      delaySeconds: cleanDelay,
      maxTimesPerDay: cleanMax,
      promoCode: popupPromoCodeDraft.trim().toUpperCase() || 'SAMO10',
      buttonText: popupButtonDraft,
      title: popupTitleDraft,
      subtitle: popupSubtitleDraft,
      ...overrides,
      updatedAt: new Date().toISOString(),
    };
    if (onUpdateNewsletterPopupConfig) {
      await onUpdateNewsletterPopupConfig(nextCfg);
    }
  };

  // SEO Active Luxury Fashion Keywords Draft State
  const [seoKeywordsDraft, setSeoKeywordsDraft] = useState<string[]>(() =>
    seoConfig?.customKeywords && seoConfig.customKeywords.length > 0
      ? [...seoConfig.customKeywords]
      : seoConfig?.defaultKeywords && seoConfig.defaultKeywords.length > 0
      ? [...seoConfig.defaultKeywords]
      : [...LUXURY_FASHION_CORE_KEYWORDS]
  );
  const [newSeoKeywordInput, setNewSeoKeywordInput] = useState<string>('');
  const [seoKeywordsDirty, setSeoKeywordsDirty] = useState<boolean>(false);
  const seoUserEditedRef = React.useRef<boolean>(false);

  useEffect(() => {
    if (!seoUserEditedRef.current && seoConfig) {
      const nextList =
        seoConfig.customKeywords && seoConfig.customKeywords.length > 0
          ? [...seoConfig.customKeywords]
          : seoConfig.defaultKeywords && seoConfig.defaultKeywords.length > 0
          ? [...seoConfig.defaultKeywords]
          : [...LUXURY_FASHION_CORE_KEYWORDS];
      setSeoKeywordsDraft(nextList);
    }
  }, [seoConfig]);

  // Add Admin Form State
  const [newAdminGmail, setNewAdminGmail] = useState('');
  const [adminFeedback, setAdminFeedback] = useState('');

  // Standard Delivery Shipping Fee & Free Threshold Draft State
  const [shippingFeeDraft, setShippingFeeDraft] = useState<string>(() =>
    String(
      typeof siteBanners.standardDeliveryFee === 'number' &&
        Number.isFinite(siteBanners.standardDeliveryFee)
        ? siteBanners.standardDeliveryFee
        : 6
    )
  );
  const [freeThresholdDraft, setFreeThresholdDraft] = useState<string>(() =>
    String(
      typeof siteBanners.freeShippingThreshold === 'number' &&
        Number.isFinite(siteBanners.freeShippingThreshold)
        ? siteBanners.freeShippingThreshold
        : 100
    )
  );
  const [checkoutDeliveryLabelDraft, setCheckoutDeliveryLabelDraft] =
    useState<string>(() =>
      typeof siteBanners.standardDeliveryCheckoutLabel === 'string'
        ? siteBanners.standardDeliveryCheckoutLabel
        : ''
    );
  const [shippingSaveFeedback, setShippingSaveFeedback] = useState<string>('');

  useEffect(() => {
    const nextFee =
      typeof siteBanners.standardDeliveryFee === 'number' &&
      Number.isFinite(siteBanners.standardDeliveryFee)
        ? siteBanners.standardDeliveryFee
        : 6;
    const nextThresh =
      typeof siteBanners.freeShippingThreshold === 'number' &&
      Number.isFinite(siteBanners.freeShippingThreshold)
        ? siteBanners.freeShippingThreshold
        : 100;
    const nextLabel =
      typeof siteBanners.standardDeliveryCheckoutLabel === 'string'
        ? siteBanners.standardDeliveryCheckoutLabel
        : '';
    setShippingFeeDraft(String(nextFee));
    setFreeThresholdDraft(String(nextThresh));
    setCheckoutDeliveryLabelDraft(nextLabel);
  }, [
    siteBanners.standardDeliveryFee,
    siteBanners.freeShippingThreshold,
    siteBanners.standardDeliveryCheckoutLabel,
  ]);

  const allMaterials = mergeMaterialsList(customMaterials, deletedMaterials);
  const allColors = mergeColorsList(customColors);
  const deptCategories = getCategoriesByDepartment(categories, itemDept);

  const isEmailAuthorized = isAuthorizedAdminEmail(currentUser?.email, admins);
  const isAuthorized =
    Boolean(currentUser) &&
    adminAuthStatus !== 'denied' &&
    (adminAuthStatus === 'authorized' || isEmailAuthorized);

  const isFullSetCategorySelected =
    itemDept === 'women' &&
    (itemIsFullSet || itemCategory.trim().toLowerCase() === 'full set');

  const standaloneProductsForDept = products.filter(
    (p) =>
      p.department === itemDept &&
      !p.isFullSet &&
      p.category.trim().toLowerCase() !== 'full set'
  );
  const allStandaloneProducts = products.filter(
    (p) => !p.isFullSet && p.category.trim().toLowerCase() !== 'full set'
  );
  const womenCategories = getCategoriesByDepartment(categories, 'women').filter(
    (c) => c.name.trim().toLowerCase() !== 'full set'
  );
  const womenStandaloneProducts = products.filter(
    (p) =>
      p.department === 'women' &&
      !p.isFullSet &&
      p.category.trim().toLowerCase() !== 'full set'
  );

  const getPresetsForSizeType = (st: SizeType): string[] => {
    if (st === 'letter') return [...LETTER_SIZES];
    if (st === 'dual_letter') {
      return Array.from(
        new Set([...DUAL_LETTER_SIZES, ...customDualLetterSizes])
      );
    }
    if (st === 'numeric') return [...NUMERIC_SIZES];
    if (st === 'months') {
      return Array.from(new Set([...MONTHS_SIZES, ...customMonthsSizes]));
    }
    if (st === 'years' || st === 'cm') {
      return Array.from(new Set([...YEARS_SIZES, ...customYearsSizes]));
    }
    return [...LETTER_SIZES];
  };

  const registerCustomSizePreset = (st: SizeType, normalizedSize: string) => {
    if (st === 'dual_letter') {
      setCustomDualLetterSizes((prev) =>
        prev.includes(normalizedSize) ||
        DUAL_LETTER_SIZES.includes(normalizedSize)
          ? prev
          : [...prev, normalizedSize]
      );
    } else if (st === 'months') {
      setCustomMonthsSizes((prev) =>
        prev.includes(normalizedSize) || MONTHS_SIZES.includes(normalizedSize)
          ? prev
          : [...prev, normalizedSize]
      );
    } else if (st === 'years' || st === 'cm') {
      setCustomYearsSizes((prev) =>
        prev.includes(normalizedSize) || YEARS_SIZES.includes(normalizedSize)
          ? prev
          : [...prev, normalizedSize]
      );
    }
  };

  const handleSelectSetPieceProduct = (
    pieceNum: 1 | 2 | 3,
    selectedProdId: string
  ) => {
    const found = products.find((p) => p.id === selectedProdId);
    if (pieceNum === 1) {
      setSetPiece1ProductId(selectedProdId);
      if (found) {
        setSetPiece1Category(found.category);
        setSetPiece1Label(found.category || 'Piece 1');
        setSetPiece1SizeType(found.sizeType);
        setSetPiece1Sizes([...found.sizes]);
        if (
          Boolean(found.hasColors) &&
          Array.isArray(found.colorVariants) &&
          found.colorVariants.length > 0
        ) {
          setSetPiece1Colors([found.colorVariants[0].colorName]);
        } else {
          setSetPiece1Colors([]);
        }
      }
    } else if (pieceNum === 2) {
      setSetPiece2ProductId(selectedProdId);
      if (found) {
        setSetPiece2Category(found.category);
        setSetPiece2Label(found.category || 'Piece 2');
        setSetPiece2SizeType(found.sizeType);
        setSetPiece2Sizes([...found.sizes]);
        if (
          Boolean(found.hasColors) &&
          Array.isArray(found.colorVariants) &&
          found.colorVariants.length > 0
        ) {
          setSetPiece2Colors([found.colorVariants[0].colorName]);
        } else {
          setSetPiece2Colors([]);
        }
      }
    } else {
      setSetPiece3ProductId(selectedProdId);
      if (found) {
        setSetPiece3Category(found.category);
        setSetPiece3Label(found.category || 'Piece 3');
        setSetPiece3SizeType(found.sizeType);
        setSetPiece3Sizes([...found.sizes]);
        if (
          Boolean(found.hasColors) &&
          Array.isArray(found.colorVariants) &&
          found.colorVariants.length > 0
        ) {
          setSetPiece3Colors([found.colorVariants[0].colorName]);
        } else {
          setSetPiece3Colors([]);
        }
      }
    }
  };

  const handleSizeTypeChange = (type: SizeType) => {
    setItemSizeType(type);
    setSelectedSizes(getPresetsForSizeType(type));
    setPerSizeRawQuantities({});
    setCustomSizeInput('');
  };

  const toggleSize = (size: string) => {
    setSelectedSizes((prev) =>
      prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]
    );
  };

  const handleAddCustomSize = () => {
    if (!customSizeInput.trim()) return;
    const rawParts = customSizeInput
      .split(',')
      .map((s) => normalizeSizeEntry(s, itemSizeType))
      .filter(Boolean);
    if (rawParts.length === 0) return;

    for (const part of rawParts) {
      registerCustomSizePreset(itemSizeType, part);
    }

    setSelectedSizes((prev) => {
      const next = [...prev];
      for (const part of rawParts) {
        if (!next.includes(part)) next.push(part);
      }
      return next.slice(0, 16);
    });
    setCustomSizeInput('');
  };

  const toggleDraftColor = (colorName: string, explicitHex?: string) => {
    setDraftColors((prev) => {
      const exists = prev.some(
        (c) => c.colorName.toLowerCase() === colorName.toLowerCase()
      );
      if (exists) {
        return prev.filter(
          (c) => c.colorName.toLowerCase() !== colorName.toLowerCase()
        );
      }
      const defaultType: SizeType =
        itemDept === 'kids'
          ? itemCategory.toLowerCase().includes('1 to 5')
            ? 'months'
            : 'years'
          : itemSizeType;
      const resolvedHex =
        explicitHex ||
        customColorHexMap[colorName.toLowerCase()] ||
        getColorSwatchHex(colorName);
      return [
        ...prev,
        {
          colorName,
          colorHex: resolvedHex,
          imageUrl: itemUrl.trim(),
          galleryUrls: ['', '', ''],
          sizeType: defaultType,
          sizes: getPresetsForSizeType(defaultType),
          rawQuantities: {},
          customSizeInput: '',
        },
      ];
    });
  };

  const handleAddAndCheckCustomColor = async (
    overrideName?: string,
    overrideHex?: string
  ) => {
    const rawName = (overrideName ?? newColorInput).trim();
    const rawHex = (overrideHex ?? newColorHexInput).trim();
    const cleanHex = /^#[0-9a-fA-F]{3,6}$/.test(rawHex) ? rawHex : '#3F4D34';
    const clean = rawName || cleanHex.toUpperCase();
    if (!clean) return;
    await onAddCustomColor(clean);
    setCustomColorHexMap((prev) => ({
      ...prev,
      [clean.toLowerCase()]: cleanHex,
    }));
    const exists = draftColors.some(
      (c) => c.colorName.toLowerCase() === clean.toLowerCase()
    );
    if (!exists) {
      const defaultType: SizeType =
        itemDept === 'kids'
          ? itemCategory.toLowerCase().includes('1 to 5')
            ? 'months'
            : 'years'
          : itemSizeType;
      setDraftColors((prev) => [
        ...prev,
        {
          colorName: clean,
          colorHex: cleanHex,
          imageUrl: itemUrl.trim(),
          galleryUrls: ['', '', ''],
          sizeType: defaultType,
          sizes: getPresetsForSizeType(defaultType),
          rawQuantities: {},
          customSizeInput: '',
        },
      ]);
    } else {
      setDraftColors((prev) =>
        prev.map((c) =>
          c.colorName.toLowerCase() === clean.toLowerCase()
            ? { ...c, colorHex: cleanHex }
            : c
        )
      );
    }
    setItemHasColors(true);
    setNewColorInput('');
  };

  const updateDraftColorField = (
    colorName: string,
    updater: (prev: DraftColorConfig) => DraftColorConfig
  ) => {
    setDraftColors((prev) =>
      prev.map((c) =>
        c.colorName.toLowerCase() === colorName.toLowerCase() ? updater(c) : c
      )
    );
  };

  const toggleMaterial = (mat: string) => {
    const matLower = mat.trim().toLowerCase();
    setSelectedMaterials((prev) =>
      prev.some((m) => m.trim().toLowerCase() === matLower)
        ? prev.filter((m) => m.trim().toLowerCase() !== matLower)
        : [...prev, mat]
    );
  };

  const handleAddAndCheckCustomMaterial = async () => {
    const clean = newMaterialInput.trim();
    if (!clean) return;
    const cleanLower = clean.toLowerCase();
    await onAddCustomMaterial(clean);
    setSelectedMaterials((prev) => [
      ...prev.filter((m) => m.trim().toLowerCase() !== cleanLower),
      clean,
    ]);
    setNewMaterialInput('');
  };

  const handleCreateProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setItemFeedback('');

    const cleanName = itemName.trim();
    if (!cleanName) {
      setItemFeedback('Product Name is required.');
      return;
    }
    if (!isFullSetCategorySelected && itemHasMaterials && selectedMaterials.length === 0) {
      setItemFeedback(
        'Please checkmark at least one Material, or uncheck "Add Material to Product".'
      );
      return;
    }

    const effectiveMaterials =
      !isFullSetCategorySelected && itemHasMaterials ? selectedMaterials : [];
    const defaultMaterialClause =
      effectiveMaterials.length > 0
        ? ` crafted in ${effectiveMaterials.join(', ')}`
        : '';

    const numericPrice = Math.max(1, Number(itemPrice) || 0);
    const numericDiscountVal =
      itemDiscountType === 'none'
        ? 0
        : Math.max(0, Number(itemDiscountValue) || 0);

    const fallbackStudioUri = `studio://${itemDept}-${createSafeSlug(
      itemCategory
    )}-${createSafeSlug(cleanName)}`;
    const primaryImage = itemUrl.trim() || fallbackStudioUri;

    const additionalUrls = [itemUrl2, itemUrl3, itemUrl4]
      .map((u) => u.trim())
      .filter((u) => Boolean(u) && u !== primaryImage);

    const resolvedShowInHomeNewArrivals = itemIsNewArrival
      ? Boolean(itemShowInHomeNewArrivals)
      : false;
    const parsedHomeNewArrivalsOrder = Number(
      itemHomeNewArrivalsOrder.trim()
    );
    const resolvedHomeNewArrivalsOrder =
      Number.isFinite(parsedHomeNewArrivalsOrder) &&
      parsedHomeNewArrivalsOrder > 0
        ? Math.max(1, Math.round(parsedHomeNewArrivalsOrder))
        : undefined;
    const resolvedIsHomeCategoryCover =
      itemDept === 'women' &&
      normalizeHomeWomenCategoryTile(itemCategory) !== null
        ? Boolean(itemIsHomeCategoryCover)
        : false;
    const resolvedShowInHomeBags = isBagCategory(itemCategory)
      ? Boolean(itemShowInHomeBags)
      : false;
    const parsedHomeBagsOrder = Number(itemHomeBagsOrder.trim());
    const resolvedHomeBagsOrder =
      isBagCategory(itemCategory) &&
      Number.isFinite(parsedHomeBagsOrder) &&
      parsedHomeBagsOrder > 0
        ? Math.max(1, Math.round(parsedHomeBagsOrder))
        : undefined;

    // CASE A: 2-PIECE LINKED FULL SET PRODUCT
    if (isFullSetCategorySelected) {
      const pool =
        womenStandaloneProducts.length > 0
          ? womenStandaloneProducts
          : allStandaloneProducts;
      const p1Id = setPiece1ProductId || pool[0]?.id || '';
      const p2Id = setPiece2ProductId || pool[1]?.id || pool[0]?.id || '';
      const prod1 = products.find((p) => p.id === p1Id);
      const prod2 = products.find((p) => p.id === p2Id);

      if (!prod1 || !prod2) {
        setItemFeedback(
          'Please select two existing store products from Women categories to link into this Full Set.'
        );
        return;
      }

      const buildPieceSubItem = (
        linked: ProductItem,
        chosenColors: string[],
        fallbackLabel: string
      ): FullSetSubItem => {
        const linkedHasColors =
          Boolean(linked.hasColors) &&
          Array.isArray(linked.colorVariants) &&
          linked.colorVariants.length > 0;

        if (linkedHasColors && linked.colorVariants) {
          const validChosen = chosenColors.filter((colName) =>
            linked.colorVariants!.some(
              (v) =>
                v.colorName.trim().toLowerCase() === colName.trim().toLowerCase()
            )
          );
          const effectiveColorNames =
            validChosen.length > 0
              ? validChosen
              : [linked.colorVariants[0].colorName];
          const filteredVariants = linked.colorVariants.filter((v) =>
            effectiveColorNames.some(
              (c) => c.trim().toLowerCase() === v.colorName.trim().toLowerCase()
            )
          );
          const leadVar = filteredVariants[0] || linked.colorVariants[0];
          const leadSizes =
            Array.isArray(leadVar.sizes) && leadVar.sizes.length > 0
              ? [...leadVar.sizes]
              : [...linked.sizes];
          const leadQtyMap = buildSizeQuantitiesMap(
            leadSizes,
            leadVar.sizeQuantities
          );
          return {
            productId: linked.id,
            productName: linked.name,
            garmentCode:
              cleanGarmentCode(leadVar.garmentCode) ||
              cleanGarmentCode(linked.garmentCode) ||
              undefined,
            pieceLabel: fallbackLabel.trim() || linked.category || 'Piece',
            sizeType: leadVar.sizeType || linked.sizeType,
            sizes: leadSizes,
            sizeQuantities: leadQtyMap,
            selectedColors: filteredVariants.map((v) => v.colorName),
            colorVariants: filteredVariants.map((v) => ({
              ...v,
              sizes: [...v.sizes],
              sizeQuantities: { ...v.sizeQuantities },
            })),
          };
        }

        const pSizes = [...linked.sizes];
        const pQtyMap: Record<string, number> = {};
        for (const sz of pSizes) {
          pQtyMap[sz] = getSizeQuantity(linked, sz);
        }
        return {
          productId: linked.id,
          productName: linked.name,
          garmentCode: cleanGarmentCode(linked.garmentCode) || undefined,
          pieceLabel: fallbackLabel.trim() || linked.category || 'Piece',
          sizeType: linked.sizeType,
          sizes: pSizes,
          sizeQuantities: pQtyMap,
          selectedColors: [],
          colorVariants: [],
        };
      };

      const sub1 = buildPieceSubItem(
        prod1,
        setPiece1Colors,
        setPiece1Label || prod1.category || 'Shirt / Top'
      );
      const sub2 = buildPieceSubItem(
        prod2,
        setPiece2Colors,
        setPiece2Label || prod2.category || 'Trousers / Bottom'
      );
      const setItemsPayload: FullSetSubItem[] = [sub1, sub2];

      const p3Id =
        setPiece3ProductId || pool[2]?.id || pool[0]?.id || '';
      const prod3 = hasThirdSetPiece
        ? products.find((p) => p.id === p3Id)
        : undefined;
      if (hasThirdSetPiece && prod3) {
        const sub3 = buildPieceSubItem(
          prod3,
          setPiece3Colors,
          setPiece3Label || prod3.category || 'Third Piece'
        );
        setItemsPayload.push(sub3);
      }

      const computeSubTotal = (sub: FullSetSubItem): number => {
        if (Array.isArray(sub.colorVariants) && sub.colorVariants.length > 0) {
          return sub.colorVariants.reduce(
            (acc, v) => acc + sumSizeQuantities(v.sizes, v.sizeQuantities),
            0
          );
        }
        return sumSizeQuantities(sub.sizes, sub.sizeQuantities);
      };

      const pieceTotals = setItemsPayload.map(computeSubTotal);
      const minSetTotal = Math.min(...pieceTotals);

      const autoGallery =
        additionalUrls.length > 0
          ? additionalUrls
          : [prod1.imageUrl, prod2.imageUrl, ...(prod3 ? [prod3.imageUrl] : [])].filter(
              (u) => Boolean(u) && u !== primaryImage
            );

      const combinedSetGarmentCode =
        setItemsPayload
          .map((s) => cleanGarmentCode(s.garmentCode))
          .filter(Boolean)
          .join('+') ||
        cleanGarmentCode(itemGarmentCode) ||
        undefined;

      await onAddProduct({
        name: cleanName.toUpperCase(),
        garmentCode: combinedSetGarmentCode,
        department: itemDept,
        category: itemCategory,
        style: itemStyle,
        price: numericPrice,
        quantity: minSetTotal,
        sizeQuantities: sub1.sizeQuantities,
        hasColors: false,
        colorVariants: [],
        isFullSet: true,
        setItems: setItemsPayload,
        isNewArrival: itemIsNewArrival,
        showInHomeNewArrivals: resolvedShowInHomeNewArrivals,
        homeNewArrivalsOrder: resolvedHomeNewArrivalsOrder,
        isHomeCategoryCover: resolvedIsHomeCategoryCover,
        showInHomeBags: resolvedShowInHomeBags,
        homeBagsOrder: resolvedHomeBagsOrder,
        discountType: itemDiscountType,
        discountValue: numericDiscountVal,
        imageUrl: itemUrl.trim() || prod1.imageUrl || fallbackStudioUri,
        galleryUrls: autoGallery.slice(0, 3),
        sizeType: sub1.sizeType,
        sizes: sub1.sizes,
        materials: [],
        description:
          itemDescription.trim() ||
          `${cleanName} — Coordinated ${setItemsPayload.length}-piece SAMO Full Set linking ${setItemsPayload.map((s) => s.productName).join(' and ')}.`,
        inStock: pieceTotals.every((t) => t > 0),
        featured: itemIsNewArrival,
      });

      setItemName('');
      setItemGarmentCode('');
      setItemUrl('');
      setItemUrl2('');
      setItemUrl3('');
      setItemUrl4('');
      setItemDescription('');
      setItemDiscountType('none');
      setItemDiscountValue('');
      setItemShowInHomeNewArrivals(true);
      setItemHomeNewArrivalsOrder('');
      setItemIsHomeCategoryCover(false);
      setItemShowInHomeBags(true);
      setItemHomeBagsOrder('');
      setHasThirdSetPiece(false);
      setItemHasColors(false);
      setDraftColors([]);
      setItemHasMaterials(false);
      setItemFeedback(
        `Added ${setItemsPayload.length}-Piece Full Set "${cleanName.toUpperCase()}" to ${itemDept.toUpperCase()} / Full Set.`
      );
      setIsAddProductModalOpen(false);
      return;
    }

    // CASE B: MULTI-COLOR PRODUCT
    if (itemHasColors) {
      if (draftColors.length === 0) {
        setItemFeedback(
          'Please checkmark at least one Color or uncheck "Product Has Multiple Colors".'
        );
        return;
      }

      const builtVariants: ProductColorVariant[] = [];
      for (const dc of draftColors) {
        if (dc.sizes.length === 0) {
          setItemFeedback(
            `Please select at least one size for color "${dc.colorName}".`
          );
          return;
        }
        const sq = buildSizeQuantitiesMap(dc.sizes, dc.rawQuantities);
        const variantImg =
          dc.imageUrl.trim() ||
          itemUrl.trim() ||
          `${fallbackStudioUri}-${createSafeSlug(dc.colorName)}`;
        const variantGallery = (dc.galleryUrls || [])
          .map((u) => (u || '').trim())
          .filter((u) => Boolean(u) && u !== variantImg)
          .slice(0, 3);
        builtVariants.push({
          colorName: dc.colorName,
          colorHex:
            dc.colorHex ||
            customColorHexMap[dc.colorName.toLowerCase()] ||
            getColorSwatchHex(dc.colorName),
          garmentCode: cleanGarmentCode(dc.garmentCode) || undefined,
          imageUrl: variantImg,
          galleryUrls: variantGallery,
          sizeType: dc.sizeType,
          sizes: dc.sizes,
          sizeQuantities: sq,
        });
      }

      const synced = syncProductFromColorVariants(builtVariants, itemSizeType);
      const mainImg =
        itemUrl.trim() || builtVariants[0]?.imageUrl || primaryImage;
      const mergedGallery =
        additionalUrls.length > 0
          ? additionalUrls
          : builtVariants[0]?.galleryUrls || [];

      await onAddProduct({
        name: cleanName.toUpperCase(),
        garmentCode: cleanGarmentCode(itemGarmentCode) || undefined,
        department: itemDept,
        category: itemCategory,
        style: itemStyle,
        price: numericPrice,
        quantity: synced.quantity,
        sizeQuantities: synced.sizeQuantities,
        hasColors: true,
        colorVariants: builtVariants,
        isFullSet: isFullSetCategorySelected,
        isNewArrival: itemIsNewArrival,
        showInHomeNewArrivals: resolvedShowInHomeNewArrivals,
        homeNewArrivalsOrder: resolvedHomeNewArrivalsOrder,
        isHomeCategoryCover: resolvedIsHomeCategoryCover,
        showInHomeBags: resolvedShowInHomeBags,
        homeBagsOrder: resolvedHomeBagsOrder,
        discountType: itemDiscountType,
        discountValue: numericDiscountVal,
        imageUrl: mainImg,
        galleryUrls: mergedGallery,
        sizeType: synced.sizeType,
        sizes: synced.sizes,
        materials: effectiveMaterials,
        description:
          itemDescription.trim() ||
          `${cleanName}${defaultMaterialClause} for SAMO ${
            itemDept === 'women' ? 'Women' : 'Kids'
          }.`,
        inStock: synced.inStock,
        featured: itemIsNewArrival,
      });
    } else {
      // CASE C: STANDARD SINGLE-COLOR PRODUCT (No color variants added)
      if (selectedSizes.length === 0) {
        setItemFeedback('Please select or add at least one Size.');
        return;
      }

      const sizeQuantities = buildSizeQuantitiesMap(
        selectedSizes,
        perSizeRawQuantities
      );
      const totalQuantity = sumSizeQuantities(selectedSizes, sizeQuantities);

      await onAddProduct({
        name: cleanName.toUpperCase(),
        garmentCode: cleanGarmentCode(itemGarmentCode) || undefined,
        department: itemDept,
        category: itemCategory,
        style: itemStyle,
        price: numericPrice,
        quantity: totalQuantity,
        sizeQuantities,
        hasColors: false,
        colorVariants: [],
        isFullSet: isFullSetCategorySelected,
        isNewArrival: itemIsNewArrival,
        showInHomeNewArrivals: resolvedShowInHomeNewArrivals,
        homeNewArrivalsOrder: resolvedHomeNewArrivalsOrder,
        isHomeCategoryCover: resolvedIsHomeCategoryCover,
        showInHomeBags: resolvedShowInHomeBags,
        homeBagsOrder: resolvedHomeBagsOrder,
        discountType: itemDiscountType,
        discountValue: numericDiscountVal,
        imageUrl: primaryImage,
        galleryUrls: additionalUrls,
        sizeType: itemSizeType,
        sizes: selectedSizes,
        materials: effectiveMaterials,
        description:
          itemDescription.trim() ||
          `${cleanName}${defaultMaterialClause} for SAMO ${
            itemDept === 'women' ? 'Women' : 'Kids'
          }.`,
        inStock: totalQuantity > 0,
        featured: itemIsNewArrival,
      });
    }

    setItemName('');
    setItemGarmentCode('');
    setItemUrl('');
    setItemUrl2('');
    setItemUrl3('');
    setItemUrl4('');
    setItemDescription('');
    setPerSizeRawQuantities({});
    setItemDiscountType('none');
    setItemDiscountValue('');
    setItemIsNewArrival(true);
    setItemShowInHomeNewArrivals(true);
    setItemHomeNewArrivalsOrder('');
    setItemIsHomeCategoryCover(false);
    setItemShowInHomeBags(true);
    setItemHomeBagsOrder('');
    setItemIsFullSet(false);
    setHasThirdSetPiece(false);
    setLinkTwoSetPieces(false);
    setItemHasColors(false);
    setDraftColors([]);
    setItemHasMaterials(false);
    setItemFeedback(
      `Published "${cleanName.toUpperCase()}" to ${itemDept.toUpperCase()} / ${itemCategory}.`
    );
    setIsAddProductModalOpen(false);
  };

  // Local Draft Updaters for Edit Product Modal (POP-UP MODAL 3 — Save-on-Click)
  const applyUpdatesToDraftProduct = (
    currentProd: ProductItem,
    updates: Partial<ProductItem>
  ): ProductItem => {
    const nextIsNew =
      updates.isNewArrival !== undefined
        ? updates.isNewArrival
        : currentProd.isNewArrival;
    const nextShowInHomeNewArrivals = nextIsNew
      ? updates.showInHomeNewArrivals !== undefined
        ? Boolean(updates.showInHomeNewArrivals)
        : Boolean(currentProd.showInHomeNewArrivals)
      : false;
    const merged: ProductItem = {
      ...currentProd,
      ...updates,
      isNewArrival: nextIsNew,
      featured: nextIsNew,
      showInHomeNewArrivals: nextShowInHomeNewArrivals,
    };

    if (
      updates.imageUrl !== undefined &&
      Array.isArray(merged.colorVariants) &&
      merged.colorVariants.length > 0
    ) {
      const firstCv = merged.colorVariants[0];
      merged.colorVariants = [
        {
          ...firstCv,
          imageUrl: updates.imageUrl,
        },
        ...merged.colorVariants.slice(1),
      ];
    }

    if (
      updates.colorVariants &&
      Array.isArray(merged.colorVariants) &&
      merged.colorVariants.length > 0
    ) {
      const synced = syncProductFromColorVariants(
        merged.colorVariants,
        merged.sizeType
      );
      merged.hasColors = true;
      merged.sizes = synced.sizes;
      merged.sizeQuantities = synced.sizeQuantities;
      merged.quantity = synced.quantity;
      merged.inStock =
        updates.inStock !== undefined ? updates.inStock : synced.inStock;
    } else if (updates.sizes || updates.sizeQuantities) {
      const nextSizes =
        Array.isArray(merged.sizes) && merged.sizes.length > 0
          ? merged.sizes
          : ['M'];
      const nextMap = buildSizeQuantitiesMap(nextSizes, merged.sizeQuantities);
      const nextTotal = sumSizeQuantities(nextSizes, nextMap);
      merged.sizes = nextSizes;
      merged.sizeQuantities = nextMap;
      merged.quantity = nextTotal;
      merged.inStock =
        updates.inStock !== undefined ? updates.inStock : nextTotal > 0;
    }
    return merged;
  };

  const handleUpdateDraftProductMeta = (
    productId: string,
    updates: Partial<ProductItem>
  ) => {
    setEditingProductDraft((prev) => {
      if (!prev || prev.id !== productId) return prev;
      return applyUpdatesToDraftProduct(prev, updates);
    });
  };

  const handleUpdateDraftProductSizeQuantity = (
    productId: string,
    size: string,
    nextQuantity: number
  ) => {
    const safeQty = Math.max(0, Math.floor(Number(nextQuantity) || 0));
    setEditingProductDraft((prev) => {
      if (!prev || prev.id !== productId) return prev;
      const nextMap = {
        ...buildSizeQuantitiesMap(prev.sizes, prev.sizeQuantities),
        [size]: safeQty,
      };
      const nextTotal = sumSizeQuantities(prev.sizes, nextMap);
      return {
        ...prev,
        sizeQuantities: nextMap,
        quantity: nextTotal,
        inStock: nextTotal > 0,
      };
    });
  };

  const handleUpdateDraftProductColorVariants = (
    productId: string,
    hasColors: boolean,
    colorVariants: ProductColorVariant[]
  ) => {
    setEditingProductDraft((prev) => {
      if (!prev || prev.id !== productId) return prev;
      if (hasColors && colorVariants.length > 0) {
        const synced = syncProductFromColorVariants(
          colorVariants,
          prev.sizeType
        );
        const editedFirstColorImg =
          prev.colorVariants?.[0] &&
          colorVariants[0]?.imageUrl !== prev.colorVariants[0]?.imageUrl;
        return {
          ...prev,
          hasColors: true,
          colorVariants,
          imageUrl: editedFirstColorImg
            ? (colorVariants[0]?.imageUrl ?? '')
            : prev.imageUrl?.trim() ||
              colorVariants[0]?.imageUrl ||
              prev.imageUrl,
          ...synced,
        };
      }
      const fallbackTotal = sumSizeQuantities(prev.sizes, prev.sizeQuantities);
      return {
        ...prev,
        hasColors: false,
        colorVariants: [],
        quantity: fallbackTotal,
        inStock: fallbackTotal > 0,
      };
    });
  };

  // Existing Catalog Product Color Variant Handlers (Operates on Edit Product Draft when modal is open)
  const handleToggleCatalogProductColorMode = async (
    prod: ProductItem,
    enable: boolean
  ) => {
    if (!enable) {
      if (editingProductDraft && editingProductDraft.id === prod.id) {
        handleUpdateDraftProductColorVariants(prod.id, false, []);
      } else {
        await onUpdateProductColorVariants(prod.id, false, []);
      }
      return;
    }
    const existing =
      prod.colorVariants && prod.colorVariants.length > 0
        ? prod.colorVariants
        : [
            {
              colorName: 'Black',
              colorHex: getColorSwatchHex('Black'),
              imageUrl: prod.imageUrl,
              galleryUrls: ['', '', ''],
              sizeType: prod.sizeType,
              sizes: [...prod.sizes],
              sizeQuantities: { ...prod.sizeQuantities },
            },
          ];
    if (editingProductDraft && editingProductDraft.id === prod.id) {
      handleUpdateDraftProductColorVariants(prod.id, true, existing);
    } else {
      await onUpdateProductColorVariants(prod.id, true, existing);
    }
  };

  const handleToggleCatalogProductColorItem = async (
    prod: ProductItem,
    colorName: string,
    explicitHex?: string
  ) => {
    const current = prod.colorVariants || [];
    const exists = current.some(
      (v) => v.colorName.toLowerCase() === colorName.toLowerCase()
    );
    let next: ProductColorVariant[];
    if (exists) {
      next = current.filter(
        (v) => v.colorName.toLowerCase() !== colorName.toLowerCase()
      );
    } else {
      const defaultSizes = getDefaultSizesForType(prod.sizeType);
      const resolvedHex =
        explicitHex ||
        customColorHexMap[colorName.toLowerCase()] ||
        getColorSwatchHex(colorName);
      next = [
        ...current,
        {
          colorName,
          colorHex: resolvedHex,
          imageUrl: prod.imageUrl,
          galleryUrls: ['', '', ''],
          sizeType: prod.sizeType,
          sizes: defaultSizes,
          sizeQuantities: buildSizeQuantitiesMap(defaultSizes, {}),
        },
      ];
    }
    if (editingProductDraft && editingProductDraft.id === prod.id) {
      handleUpdateDraftProductColorVariants(prod.id, next.length > 0, next);
    } else {
      await onUpdateProductColorVariants(prod.id, next.length > 0, next);
    }
  };

  const handleCatalogVariantChange = async (
    prod: ProductItem,
    colorName: string,
    updater: (v: ProductColorVariant) => ProductColorVariant
  ) => {
    if (editingProductDraft && editingProductDraft.id === prod.id) {
      setEditingProductDraft((prev) => {
        if (!prev || prev.id !== prod.id) return prev;
        const current = prev.colorVariants || [];
        const next = current.map((v) =>
          v.colorName.toLowerCase() === colorName.toLowerCase() ? updater(v) : v
        );
        const synced = syncProductFromColorVariants(next, prev.sizeType);
        const editedFirstColorImage =
          current[0] &&
          current[0].colorName.toLowerCase() === colorName.toLowerCase() &&
          next[0]?.imageUrl !== current[0]?.imageUrl;
        return {
          ...prev,
          hasColors: true,
          colorVariants: next,
          imageUrl: editedFirstColorImage
            ? (next[0]?.imageUrl ?? '')
            : prev.imageUrl?.trim() || next[0]?.imageUrl || prev.imageUrl,
          ...synced,
        };
      });
      return;
    }
    const current = prod.colorVariants || [];
    const next = current.map((v) =>
      v.colorName.toLowerCase() === colorName.toLowerCase() ? updater(v) : v
    );
    await onUpdateProductColorVariants(prod.id, true, next);
  };

  const handleCatalogAddCustomColorToProduct = async (
    prod: ProductItem,
    overrideName?: string,
    overrideHex?: string
  ) => {
    const rawName = (
      overrideName ??
      catalogCustomColorInputs[prod.id] ??
      ''
    ).trim();
    const rawHex = (
      overrideHex ??
      catalogCustomColorHexInputs[prod.id] ??
      '#3F4D34'
    ).trim();
    const cleanHex = /^#[0-9a-fA-F]{3,6}$/.test(rawHex) ? rawHex : '#3F4D34';
    const raw = rawName || cleanHex.toUpperCase();
    if (!raw) return;
    await onAddCustomColor(raw);
    setCustomColorHexMap((prev) => ({
      ...prev,
      [raw.toLowerCase()]: cleanHex,
    }));
    const exists = (prod.colorVariants || []).some(
      (v) => v.colorName.toLowerCase() === raw.toLowerCase()
    );
    if (!exists) {
      await handleToggleCatalogProductColorItem(prod, raw, cleanHex);
    } else {
      await handleCatalogVariantChange(prod, raw, (v) => ({
        ...v,
        colorHex: cleanHex,
      }));
    }
    setCatalogCustomColorInputs((prev) => ({ ...prev, [prod.id]: '' }));
  };

  const handleCreatePromoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPromoFeedback('');
    const code = newPromoCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');
    const val = Math.max(1, Number(newPromoValue) || 0);
    const maxUsesNum = Math.max(0, Math.floor(Number(newPromoMaxUsesPerEmail) || 0));
    if (!code) {
      setPromoFeedback('Enter a valid promo code (e.g. SAMO20).');
      return;
    }
    await onAddPromoCode({
      code,
      discountType: newPromoType,
      discountValue: val,
      ...(maxUsesNum > 0 ? { maxUsesPerEmail: maxUsesNum } : {}),
      active: true,
    });
    setNewPromoCode('');
    const limitLabel =
      maxUsesNum === 1
        ? '1 use per email'
        : maxUsesNum > 1
        ? `${maxUsesNum} uses per email`
        : 'Unlimited uses per email';
    setPromoFeedback(
      `Promo code "${code}" (${
        newPromoType === 'percentage' ? `${val}% Off` : `$${val} Off`
      } · ${limitLabel}) is now live.`
    );
  };

  const handleCreateCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatFeedback('');
    const rawName = newCatName.trim();
    if (!rawName) return;
    const cleanName =
      newCatDept === 'kids' ? normalizeKidsCategoryName(rawName) : rawName;
    if (
      newCatDept === 'kids' &&
      cleanName.trim().toLowerCase() === 'full set'
    ) {
      setCatFeedback('Full Set is only available in the Women department.');
      return;
    }

    const existingDeptCats = getCategoriesByDepartment(categories, newCatDept);
    const defaultNextOrder = existingDeptCats.length + 1;
    const parsedOrder = Number(newCatOrderInput.trim());
    const finalSortOrder =
      newCatOrderInput.trim() !== '' &&
      Number.isFinite(parsedOrder) &&
      parsedOrder > 0
        ? Math.round(parsedOrder * 100) / 100
        : defaultNextOrder;

    await onAddCategory({
      name: cleanName,
      slug: createSafeSlug(cleanName),
      department: newCatDept,
      description:
        newCatDesc.trim() ||
        `Curated ${cleanName} collection for SAMO ${newCatDept}.`,
      sortOrder: finalSortOrder,
      sizeGuides: newCatSizeGuides,
    });

    setNewCatName('');
    setNewCatDesc('');
    setNewCatOrderInput('');
    setNewCatSizeGuides(['tops_guide']);
    setCatFeedback(
      `Category "${cleanName}" (#${finalSortOrder}) added to ${newCatDept.toUpperCase()} with full banner & display structure.`
    );
    setIsAddCategoryModalOpen(false);
  };

  const handleAddAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminFeedback('');
    const cleanEmail = newAdminGmail.trim().toLowerCase();
    if (!cleanEmail.endsWith('@gmail.com')) {
      setAdminFeedback(
        'Please enter a valid @gmail.com address for Google Auth access.'
      );
      return;
    }
    await onAddAdminByEmail(cleanEmail);
    setNewAdminGmail('');
    setAdminFeedback(`Granted /admin access to ${cleanEmail}.`);
  };

  const handleExportCloudflareJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      brand: 'SAMO (Est. 1999)',
      categories,
      products,
      promoCodes,
      customMaterials,
      customColors,
      orders,
      preorders,
      admins,
      siteBanners,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'samo-catalog-backup.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const [localSiteBanners, setLocalSiteBanners] =
    useState<SiteBannersConfig>(siteBanners);
  useEffect(() => {
    setLocalSiteBanners(siteBanners);
  }, [siteBanners]);

  // Update a single field of siteBanners (keeps text edits in local draft until Save; persists discrete actions immediately)
  const updateSiteBannerField = async <K extends keyof SiteBannersConfig>(
    field: K,
    value: SiteBannersConfig[K],
    feedbackLabel?: string,
    persistImmediately?: boolean
  ) => {
    const next: SiteBannersConfig = {
      ...localSiteBanners,
      [field]: value,
    };
    setLocalSiteBanners(next);
    const shouldPersistNow =
      persistImmediately ??
      (typeof value === 'boolean' ||
        field === 'homeHeroMediaType' ||
        field === 'heroHeadlineSize');
    if (shouldPersistNow) {
      await onUpdateSiteBanners(next);
      if (feedbackLabel) {
        setBannerFeedback(`✓ Updated ${feedbackLabel}`);
        setTimeout(() => setBannerFeedback(''), 3500);
      }
    }
  };

  // Update or toggle a category in-feed banner
  const updateCategoryBanner = async (
    categoryKey: string,
    department: Department | 'collection',
    categoryName: string,
    updater: (prev: CategoryBannerConfig) => CategoryBannerConfig,
    feedbackLabel?: string
  ) => {
    const existing =
      localSiteBanners.categoryBanners?.[categoryKey] ||
      buildDefaultCategoryBannerForCategory(
        department,
        categoryName,
        categoryKey
      );
    const updatedItem = {
      ...updater(existing),
      updatedAt: new Date().toISOString(),
    };
    if (feedbackLabel) {
      const oldUrls = [
        existing.imageUrl,
        existing.desktopImageUrl,
        existing.videoUrl,
        existing.desktopVideoUrl,
      ]
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter(Boolean);
      const newUrls = new Set(
        [
          updatedItem.imageUrl,
          updatedItem.desktopImageUrl,
          updatedItem.videoUrl,
          updatedItem.desktopVideoUrl,
        ]
          .map((u) => (typeof u === 'string' ? u.trim() : ''))
          .filter(Boolean)
      );
      const removedBannerUrls = oldUrls.filter((u) => !newUrls.has(u));
      if (removedBannerUrls.length > 0) {
        deleteMediaFromR2(removedBannerUrls).catch(() => {});
      }
    }
    const next: SiteBannersConfig = {
      ...localSiteBanners,
      categoryBanners: {
        ...(localSiteBanners.categoryBanners || {}),
        [categoryKey]: updatedItem,
      },
    };
    setLocalSiteBanners(next);
    if (feedbackLabel) {
      await onUpdateSiteBanners(next);
      setBannerFeedback(`✓ ${feedbackLabel}`);
      setTimeout(() => setBannerFeedback(''), 3500);
    }
  };

  // ============================================================================
  // EDIT PRODUCT MODAL R2 CLEANUP, UNSAVED CHANGES GUARD & SAVE CONFIRMATION
  // ============================================================================
  const collectProductR2ImageUrls = React.useCallback(
    (prod: ProductItem | null | undefined): string[] => {
      if (!prod) return [];
      const urls: string[] = [
        prod.imageUrl,
        ...(prod.galleryUrls || []),
        ...(prod.colorVariants || []).flatMap((cv) => [
          cv.imageUrl,
          ...(cv.galleryUrls || []),
        ]),
      ]
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter(Boolean);
      return Array.from(new Set(urls));
    },
    []
  );

  const buildFinalSavedProductFromDraft = React.useCallback(
    (draft: ProductItem): ProductItem => {
      const rawGarmentInput = editProdGarmentInputs[draft.id];
      const finalGarmentCode =
        rawGarmentInput !== undefined
          ? cleanGarmentCode(rawGarmentInput)
          : draft.garmentCode;
      const cleanedGallery = (draft.galleryUrls || [])
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter(Boolean);
      const cleanedColorVariants = Array.isArray(draft.colorVariants)
        ? draft.colorVariants.map((cv) => ({
            ...cv,
            imageUrl: typeof cv.imageUrl === 'string' ? cv.imageUrl.trim() : '',
            galleryUrls: (cv.galleryUrls || [])
              .map((u) => (typeof u === 'string' ? u.trim() : ''))
              .filter(Boolean),
          }))
        : [];
      return {
        ...draft,
        imageUrl:
          typeof draft.imageUrl === 'string' ? draft.imageUrl.trim() : '',
        garmentCode: finalGarmentCode,
        galleryUrls: cleanedGallery,
        colorVariants: cleanedColorVariants,
      };
    },
    [editProdGarmentInputs]
  );

  const normalizeProductForDirtyCheck = React.useCallback(
    (prod: ProductItem) => {
      const cleaned = buildFinalSavedProductFromDraft(prod);
      return JSON.stringify({
        name: cleaned.name || '',
        garmentCode: cleaned.garmentCode || '',
        department: cleaned.department,
        category: cleaned.category || '',
        style: cleaned.style,
        price: Number(cleaned.price || 0),
        discountType: cleaned.discountType || 'none',
        discountValue: Number(cleaned.discountValue || 0),
        isNewArrival: Boolean(cleaned.isNewArrival),
        showInHomeNewArrivals: Boolean(
          cleaned.isNewArrival && cleaned.showInHomeNewArrivals
        ),
        homeNewArrivalsOrder: Number(cleaned.homeNewArrivalsOrder || 0),
        isHomeCategoryCover: Boolean(cleaned.isHomeCategoryCover),
        showInHomeBags: Boolean(cleaned.showInHomeBags),
        homeBagsOrder: Number(cleaned.homeBagsOrder || 0),
        isFullSet: Boolean(cleaned.isFullSet),
        inStock: Boolean(cleaned.inStock),
        quantity: Number(cleaned.quantity || 0),
        sizeType: cleaned.sizeType,
        imageUrl: cleaned.imageUrl || '',
        galleryUrls: cleaned.galleryUrls || [],
        description: cleaned.description || '',
        materials: Array.isArray(cleaned.materials) ? cleaned.materials : [],
        sizes: Array.isArray(cleaned.sizes) ? cleaned.sizes : [],
        sizeQuantities: cleaned.sizeQuantities || {},
        hasColors: Boolean(cleaned.hasColors),
        colorVariants: Array.isArray(cleaned.colorVariants)
          ? cleaned.colorVariants.map((cv) => ({
              colorName: cv.colorName || '',
              colorHex: cv.colorHex || '',
              garmentCode: cv.garmentCode || '',
              imageUrl: cv.imageUrl || '',
              galleryUrls: cv.galleryUrls || [],
              sizeType: cv.sizeType,
              sizes: Array.isArray(cv.sizes) ? cv.sizes : [],
              sizeQuantities: cv.sizeQuantities || {},
            }))
          : [],
        setItems: Array.isArray(cleaned.setItems) ? cleaned.setItems : [],
      });
    },
    [buildFinalSavedProductFromDraft]
  );

  const hasUnsavedDraftProductChanges = React.useCallback(
    (
      original: ProductItem | undefined,
      draft: ProductItem | null
    ): boolean => {
      if (!original || !draft) return false;
      if (draftUploadedR2Urls.length > 0) return true;
      return (
        normalizeProductForDirtyCheck(original) !==
        normalizeProductForDirtyCheck(draft)
      );
    },
    [draftUploadedR2Urls, normalizeProductForDirtyCheck]
  );

  const handleAttemptCloseEditProductModal = () => {
    if (!editingProductDraft) {
      setEditingProductId(null);
      return;
    }
    const original = products.find((p) => p.id === editingProductDraft.id);
    if (hasUnsavedDraftProductChanges(original, editingProductDraft)) {
      setDiscardDraftConfirmOpen(true);
    } else {
      setDraftUploadedR2Urls([]);
      setProductPendingSave(null);
      setDiscardDraftConfirmOpen(false);
      setEditingProductId(null);
    }
  };

  const handleConfirmDiscardDraftChanges = async () => {
    const draftId = editingProductDraft?.id;
    const original = draftId
      ? products.find((p) => p.id === draftId)
      : undefined;
    const originalUrls = new Set(collectProductR2ImageUrls(original));
    const orphanDraftUploads = draftUploadedR2Urls.filter(
      (u) => u && !originalUrls.has(u)
    );
    setDiscardDraftConfirmOpen(false);
    setProductPendingSave(null);
    setDraftUploadedR2Urls([]);
    if (draftId) {
      setEditProdGarmentInputs((prev) => {
        const next = { ...prev };
        delete next[draftId];
        return next;
      });
      setEditProdPriceInputs((prev) => {
        const next = { ...prev };
        delete next[draftId];
        return next;
      });
      setEditProdDiscountInputs((prev) => {
        const next = { ...prev };
        delete next[draftId];
        return next;
      });
    }
    setEditingProductId(null);
    if (orphanDraftUploads.length > 0) {
      try {
        await deleteMediaFromR2(orphanDraftUploads);
      } catch (r2Err) {
        console.warn('[SAMO R2] Discard draft media cleanup notice:', r2Err);
      }
    }
  };

  const handleConfirmSaveProduct = async (draftToSave: ProductItem) => {
    if (isSavingProduct) return;
    const finalProduct = buildFinalSavedProductFromDraft(draftToSave);
    const original = products.find((p) => p.id === draftToSave.id);
    const candidateOldUrls = Array.from(
      new Set([
        ...collectProductR2ImageUrls(original),
        ...draftUploadedR2Urls,
      ])
    );
    const keptUrlsOnThisProduct = new Set(
      collectProductR2ImageUrls(finalProduct)
    );
    const otherProductsUrls = new Set(
      products
        .filter((p) => p.id !== draftToSave.id)
        .flatMap((p) => collectProductR2ImageUrls(p))
    );
    const removedOrReplacedUrls = candidateOldUrls.filter(
      (u) => u && !keptUrlsOnThisProduct.has(u) && !otherProductsUrls.has(u)
    );

    setIsSavingProduct(true);
    setSaveProductModalError('');

    try {
      await onUpdateProductMeta(finalProduct.id, {
        ...finalProduct,
        updatedAt: new Date().toISOString(),
      });

      setDraftUploadedR2Urls([]);

      if (removedOrReplacedUrls.length > 0) {
        deleteMediaFromR2(removedOrReplacedUrls).catch((r2Err) => {
          console.warn('[SAMO R2] Replaced media cleanup notice:', r2Err);
        });
      }

      setItemFeedback(
        `✓ Saved product "${finalProduct.name}" (${finalProduct.department.toUpperCase()} / ${finalProduct.category}${
          finalProduct.isNewArrival ? ' · In New Arrivals' : ''
        }).`
      );
      setProductPendingSave(null);
      setDiscardDraftConfirmOpen(false);
      setEditingProductDraft(null);
      setEditingProductId(null);
    } catch (saveErr) {
      const msg =
        saveErr instanceof Error
          ? saveErr.message
          : 'Failed to save product to Cloudflare D1.';
      setSaveProductModalError(msg);
      setItemFeedback(`⚠ Error saving "${finalProduct.name}": ${msg}`);
    } finally {
      setIsSavingProduct(false);
    }
  };

  const filteredOrders = filterOrdersByQuery(orders, orderSearchQuery);
  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status === 'pending'),
    [orders]
  );
  const validPreorders = useMemo(
    () => preorders.filter((p) => Boolean(p.productName)),
    [preorders]
  );
  const pendingPreorders = useMemo(
    () => validPreorders.filter((p) => p.status === 'pending'),
    [validPreorders]
  );

  // ============================================================================
  // ADMIN OUT-OF-STOCK ORDER ALERTS & NOTIFICATION CENTER (ZERO CLOUDFLARE QUOTA)
  // ============================================================================
  const getOrderStockAlerts = React.useCallback(
    (
      order: OrderItem
    ): Array<{
      id: string;
      type: 'product' | 'size';
      productName: string;
      sizeLabel: string;
      message: string;
    }> => {
      const alerts: Array<{
        id: string;
        type: 'product' | 'size';
        productName: string;
        sizeLabel: string;
        message: string;
      }> = [];
      const seenIds = new Set<string>();

      const itemsToCheck =
        Array.isArray(order.orderedItems) && order.orderedItems.length > 0
          ? order.orderedItems
          : [
              {
                productId: '',
                productName: order.primaryProductName || '',
                selectedSize: order.primaryProductSize || '',
                selectedColor: undefined,
                selectedSetSizes: undefined,
                quantity: 1,
                unitPrice: order.totalPrice,
              },
            ];

      for (const oi of itemsToCheck) {
        const liveProd = products.find(
          (p) =>
            (oi.productId && p.id === oi.productId) ||
            (oi.productName &&
              p.name.trim().toLowerCase() ===
                oi.productName.trim().toLowerCase())
        );
        if (!liveProd) continue;

        const hasColors =
          Boolean(liveProd.hasColors) &&
          Array.isArray(liveProd.colorVariants) &&
          liveProd.colorVariants.length > 0;
        const totalProductQty = hasColors
          ? syncProductFromColorVariants(
              liveProd.colorVariants!,
              liveProd.sizeType
            ).quantity
          : sumSizeQuantities(liveProd.sizes, liveProd.sizeQuantities);

        const isEntireProductOut = !liveProd.inStock || totalProductQty <= 0;

        if (isEntireProductOut) {
          const alertId = `${order.id}-${liveProd.id}-product-out`;
          if (!seenIds.has(alertId)) {
            seenIds.add(alertId);
            alerts.push({
              id: alertId,
              type: 'product',
              productName: liveProd.name,
              sizeLabel: oi.selectedSize || 'All Sizes',
              message: `ENTIRE PRODUCT OUT OF STOCK — ${liveProd.name} has 0 total quantity left across all sizes`,
            });
          }
          continue;
        }

        // Check specific ordered size (or color + size)
        const cleanSize = String(oi.selectedSize || '').trim();
        if (cleanSize && !cleanSize.includes(':')) {
          let sizeQty = 0;
          if (hasColors && oi.selectedColor) {
            const matchedVariant = liveProd.colorVariants!.find(
              (v) =>
                v.colorName.trim().toLowerCase() ===
                oi.selectedColor!.trim().toLowerCase()
            );
            sizeQty = matchedVariant
              ? Number(matchedVariant.sizeQuantities?.[cleanSize] ?? 0)
              : Number(liveProd.sizeQuantities?.[cleanSize] ?? 0);
          } else {
            sizeQty = Number(liveProd.sizeQuantities?.[cleanSize] ?? 0);
          }

          if (sizeQty <= 0) {
            const alertId = `${order.id}-${liveProd.id}-${cleanSize}-${oi.selectedColor || 'std'}-size-out`;
            if (!seenIds.has(alertId)) {
              seenIds.add(alertId);
              alerts.push({
                id: alertId,
                type: 'size',
                productName: liveProd.name,
                sizeLabel: cleanSize,
                message: `SIZE OUT OF STOCK — ${liveProd.name} (Size ${cleanSize}${oi.selectedColor ? ` · ${oi.selectedColor}` : ''}) now has 0 quantity left`,
              });
            }
          }
        }

        // Check Full Set linked pieces if ordered item is a Full Set
        if (
          liveProd.isFullSet &&
          Array.isArray(oi.selectedSetSizes) &&
          oi.selectedSetSizes.length > 0
        ) {
          for (const chosenPiece of oi.selectedSetSizes) {
            const chosenPieceSize = chosenPiece.selectedSize;
            if (!chosenPieceSize) continue;
            const linkedPieceProd = chosenPiece.productId
              ? products.find((p) => p.id === chosenPiece.productId)
              : null;
            if (linkedPieceProd) {
              const pieceTotalQty = sumSizeQuantities(
                linkedPieceProd.sizes,
                linkedPieceProd.sizeQuantities
              );
              const pieceSizeQty = Number(
                linkedPieceProd.sizeQuantities?.[chosenPieceSize] ?? 0
              );
              if (!linkedPieceProd.inStock || pieceTotalQty <= 0) {
                const alertId = `${order.id}-${linkedPieceProd.id}-product-out`;
                if (!seenIds.has(alertId)) {
                  seenIds.add(alertId);
                  alerts.push({
                    id: alertId,
                    type: 'product',
                    productName: linkedPieceProd.name,
                    sizeLabel: chosenPieceSize,
                    message: `ENTIRE PRODUCT OUT OF STOCK — ${linkedPieceProd.name} has 0 total quantity left across all sizes`,
                  });
                }
              } else if (pieceSizeQty <= 0) {
                const alertId = `${order.id}-${linkedPieceProd.id}-${chosenPieceSize}-size-out`;
                if (!seenIds.has(alertId)) {
                  seenIds.add(alertId);
                  alerts.push({
                    id: alertId,
                    type: 'size',
                    productName: linkedPieceProd.name,
                    sizeLabel: chosenPieceSize,
                    message: `SIZE OUT OF STOCK — ${linkedPieceProd.name} (Size ${chosenPieceSize}) now has 0 quantity left`,
                  });
                }
              }
            }
          }
        }
      }

      return alerts;
    },
    [products]
  );

  const [isNotificationCenterOpen, setIsNotificationCenterOpen] =
    useState<boolean>(false);
  const [notificationFilter, setNotificationFilter] = useState<
    'all' | 'out_of_stock' | 'orders' | 'activity'
  >('all');
  const [soundAlertsEnabled, setSoundAlertsEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('samo_admin_sound_alerts_v1') !== 'false';
    } catch {
      return true;
    }
  });
  const [soundPreset, setSoundPreset] = useState<'tone1' | 'tone2' | 'tone3'>(
    () => {
      try {
        const saved = localStorage.getItem('samo_admin_sound_preset_v1');
        if (saved === 'tone1' || saved === 'tone2' || saved === 'tone3') {
          return saved;
        }
        return 'tone1';
      } catch {
        return 'tone1';
      }
    }
  );
  const MAX_ADMIN_NOTIFICATIONS = 35;

  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(
    () => {
      try {
        const raw = localStorage.getItem('samo_admin_read_notifs_v1');
        const parsed = raw ? JSON.parse(raw) : [];
        const localIds = Array.isArray(parsed)
          ? parsed.slice(0, MAX_ADMIN_NOTIFICATIONS)
          : [];
        const syncedIds = Array.isArray(adminNotificationState?.readIds)
          ? adminNotificationState.readIds
          : [];
        return Array.from(new Set([...syncedIds, ...localIds])).slice(
          0,
          MAX_ADMIN_NOTIFICATIONS
        );
      } catch {
        return Array.isArray(adminNotificationState?.readIds)
          ? adminNotificationState.readIds.slice(0, MAX_ADMIN_NOTIFICATIONS)
          : [];
      }
    }
  );
  const [dismissedNotificationIds, setDismissedNotificationIds] = useState<
    string[]
  >(() => {
    try {
      const raw = localStorage.getItem('samo_admin_dismissed_notifs_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      const localIds = Array.isArray(parsed)
        ? parsed.slice(0, MAX_ADMIN_NOTIFICATIONS)
        : [];
      const syncedIds = Array.isArray(adminNotificationState?.dismissedIds)
        ? adminNotificationState.dismissedIds
        : [];
      return Array.from(new Set([...syncedIds, ...localIds])).slice(
        0,
        MAX_ADMIN_NOTIFICATIONS
      );
    } catch {
      return Array.isArray(adminNotificationState?.dismissedIds)
        ? adminNotificationState.dismissedIds.slice(0, MAX_ADMIN_NOTIFICATIONS)
        : [];
    }
  });
  const [markedAllReadAt, setMarkedAllReadAt] = useState<string | undefined>(
    () => {
      try {
        return (
          adminNotificationState?.markedAllReadAt ||
          localStorage.getItem('samo_admin_marked_all_read_at_v1') ||
          undefined
        );
      } catch {
        return adminNotificationState?.markedAllReadAt;
      }
    }
  );
  const [clearedAllAt, setClearedAllAt] = useState<string | undefined>(() => {
    try {
      return (
        adminNotificationState?.clearedAllAt ||
        localStorage.getItem('samo_admin_cleared_all_at_v1') ||
        undefined
      );
    } catch {
      return adminNotificationState?.clearedAllAt;
    }
  });

  // Sync shared notification read/dismissed state across all admin emails & devices
  useEffect(() => {
    if (!adminNotificationState) return;
    if (Array.isArray(adminNotificationState.readIds)) {
      setReadNotificationIds((prev) => {
        const merged = Array.from(
          new Set([...adminNotificationState.readIds, ...prev])
        ).slice(0, MAX_ADMIN_NOTIFICATIONS);
        try {
          localStorage.setItem(
            'samo_admin_read_notifs_v1',
            JSON.stringify(merged)
          );
        } catch {}
        return merged;
      });
    }
    if (Array.isArray(adminNotificationState.dismissedIds)) {
      setDismissedNotificationIds((prev) => {
        const merged = Array.from(
          new Set([...adminNotificationState.dismissedIds, ...prev])
        ).slice(0, MAX_ADMIN_NOTIFICATIONS);
        try {
          localStorage.setItem(
            'samo_admin_dismissed_notifs_v1',
            JSON.stringify(merged)
          );
        } catch {}
        return merged;
      });
    }
    if (typeof adminNotificationState.markedAllReadAt === 'string') {
      setMarkedAllReadAt((prev) => {
        if (
          !prev ||
          new Date(adminNotificationState.markedAllReadAt!).getTime() >
            new Date(prev).getTime()
        ) {
          try {
            localStorage.setItem(
              'samo_admin_marked_all_read_at_v1',
              adminNotificationState.markedAllReadAt!
            );
          } catch {}
          return adminNotificationState.markedAllReadAt;
        }
        return prev;
      });
    }
    if (typeof adminNotificationState.clearedAllAt === 'string') {
      setClearedAllAt((prev) => {
        if (
          !prev ||
          new Date(adminNotificationState.clearedAllAt!).getTime() >
            new Date(prev).getTime()
        ) {
          try {
            localStorage.setItem(
              'samo_admin_cleared_all_at_v1',
              adminNotificationState.clearedAllAt!
            );
          } catch {}
          return adminNotificationState.clearedAllAt;
        }
        return prev;
      });
    }
  }, [adminNotificationState]);

  const [confirmDeleteAllNotifications, setConfirmDeleteAllNotifications] =
    useState<boolean>(false);
  const [adminActivityLog, setAdminActivityLog] = useState<
    Array<{
      id: string;
      title: string;
      detail: string;
      createdAt: string;
    }>
  >(() => {
    try {
      const raw = localStorage.getItem('samo_admin_activity_log_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.slice(0, MAX_ADMIN_NOTIFICATIONS)
        : [];
    } catch {
      return [];
    }
  });

  const audioCtxRef = useRef<AudioContext | null>(null);

  const playAdminNotificationChime = React.useCallback(
    (forcePlay = false, presetOverride?: 'tone1' | 'tone2' | 'tone3') => {
      if (!forcePlay && !soundAlertsEnabled) return;
      const activePreset = presetOverride || soundPreset;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;

        if (activePreset === 'tone2') {
          // Tone 2: Soft Luxury Chime (Three-note ascending harmonic triad C5 -> E5 -> G5)
          const notes = [523.25, 659.25, 783.99];
          notes.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const start = now + idx * 0.085;
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, start);
            gain.gain.setValueAtTime(0.001, start);
            gain.gain.exponentialRampToValueAtTime(0.15, start + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, start + 0.26);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + 0.27);
          });
        } else if (activePreset === 'tone3') {
          // Tone 3: Modern Studio Pulse (Crisp double-tap synth alert D6 -> A6)
          const notes = [
            { freq: 1174.66, offset: 0, duration: 0.09 },
            { freq: 1760.0, offset: 0.095, duration: 0.18 },
          ];
          notes.forEach((n) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const start = now + n.offset;
            osc.type = 'sine';
            osc.frequency.setValueAtTime(n.freq, start);
            gain.gain.setValueAtTime(0.001, start);
            gain.gain.exponentialRampToValueAtTime(0.17, start + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.001, start + n.duration);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + n.duration + 0.01);
          });
        } else {
          // Tone 1: Classic Crystal Bell (Warm dual-note A5 -> E6 bell chime)
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const gain = ctx.createGain();

          osc1.type = 'sine';
          osc2.type = 'sine';
          osc1.frequency.setValueAtTime(880, now); // A5
          osc2.frequency.setValueAtTime(1318.5, now + 0.11); // E6

          gain.gain.setValueAtTime(0.001, now);
          gain.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

          osc1.connect(gain);
          osc2.connect(gain);
          gain.connect(ctx.destination);

          osc1.start(now);
          osc1.stop(now + 0.12);
          osc2.start(now + 0.11);
          osc2.stop(now + 0.35);
        }
      } catch {
        // Ignore if browser blocked audio before first tap
      }
    },
    [soundAlertsEnabled, soundPreset]
  );

  // Unlock AudioContext on first admin tap/click (iPhone Safari & Android Chrome requirement)
  useEffect(() => {
    const unlockAudio = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        if (audioCtxRef.current.state === 'suspended') {
          audioCtxRef.current.resume().catch(() => {});
        }
      } catch {}
    };
    window.addEventListener('pointerdown', unlockAudio, {
      once: true,
      passive: true,
    });
    return () => window.removeEventListener('pointerdown', unlockAudio);
  }, []);

  const recordAdminActivity = React.useCallback(
    (title: string, detail: string) => {
      const cleanDetail = detail.replace(/^✓\s*/, '').trim();
      if (!cleanDetail) return;
      setAdminActivityLog((prev) => {
        if (prev[0]?.detail === cleanDetail) return prev;
        const entry = {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title,
          detail: cleanDetail,
          createdAt: new Date().toISOString(),
        };
        const next = [entry, ...prev].slice(0, 35);
        try {
          localStorage.setItem(
            'samo_admin_activity_log_v1',
            JSON.stringify(next)
          );
        } catch {}
        return next;
      });
    },
    []
  );

  useEffect(() => {
    if (itemFeedback && !itemFeedback.toLowerCase().includes('cannot')) {
      recordAdminActivity('Catalog Item Updated', itemFeedback);
    }
  }, [itemFeedback, recordAdminActivity]);

  useEffect(() => {
    if (catFeedback && !catFeedback.toLowerCase().includes('please')) {
      recordAdminActivity('Category / Feed Banner Updated', catFeedback);
    }
  }, [catFeedback, recordAdminActivity]);

  useEffect(() => {
    if (bannerFeedback) {
      recordAdminActivity('Site Banner / Media Updated', bannerFeedback);
    }
  }, [bannerFeedback, recordAdminActivity]);

  const adminNotifications = useMemo(() => {
    const list: Array<{
      id: string;
      category: 'out_of_stock' | 'orders' | 'activity';
      badgeLabel: string;
      badgeTone: 'red' | 'amber' | 'emerald' | 'zinc';
      title: string;
      detail: string;
      timestamp: string;
      orderId?: string;
      productId?: string;
    }> = [];

    // 1. Out-of-stock alerts triggered on orders
    for (const ord of orders.slice(0, 25)) {
      const stockAlerts = getOrderStockAlerts(ord);
      for (const st of stockAlerts) {
        list.push({
          id: `notif-stock-${st.id}`,
          category: 'out_of_stock',
          badgeLabel:
            st.type === 'product'
              ? 'ENTIRE PRODUCT OUT OF STOCK'
              : 'SIZE OUT OF STOCK',
          badgeTone: st.type === 'product' ? 'red' : 'amber',
          title: `${st.productName}${st.type === 'size' ? ` (Size ${st.sizeLabel})` : ''}`,
          detail: `${st.message} · Order ${ord.orderNumber} (${ord.customerName})`,
          timestamp: ord.createdAt,
          orderId: ord.id,
        });
      }
    }

    // 2. Client Orders (Pending & Recent Accepted)
    for (const ord of orders.slice(0, 20)) {
      const stockAlerts = getOrderStockAlerts(ord);
      const stockSuffix =
        stockAlerts.length > 0
          ? ` · ⚠ ${stockAlerts.map((a) => (a.type === 'product' ? `${a.productName} 0 total stock left` : `${a.productName} Size ${a.sizeLabel} 0 left`)).join(', ')}`
          : '';
      list.push({
        id: `notif-order-${ord.id}-${ord.status}`,
        category: 'orders',
        badgeLabel:
          ord.status === 'pending'
            ? 'NEW ORDER · PENDING'
            : ord.status === 'accepted'
            ? 'ORDER ACCEPTED'
            : 'ORDER REJECTED',
        badgeTone:
          ord.status === 'pending'
            ? 'amber'
            : ord.status === 'accepted'
            ? 'emerald'
            : 'red',
        title: `${ord.orderNumber} — ${ord.customerName} ($${ord.totalPrice.toLocaleString()})`,
        detail: `${ord.itemsSummary} · ${ord.paymentMethod || 'Whish/OMT Payment'}${stockSuffix}`,
        timestamp: ord.createdAt,
        orderId: ord.id,
      });
    }

    // 3. Pending Preorders for Out-of-Stock Sizes
    for (const pre of pendingPreorders.slice(0, 10)) {
      list.push({
        id: `notif-preorder-${pre.id}`,
        category: 'orders',
        badgeLabel: 'PREORDER REQUEST',
        badgeTone: 'amber',
        title: `${pre.productName} — Requested Size ${pre.selectedSize}`,
        detail: `Client Contact: ${pre.customerContact}${pre.selectedColor ? ` · Color: ${pre.selectedColor}` : ''}`,
        timestamp: pre.createdAt,
      });
    }

    // 4. Catalog products currently completely out of stock
    for (const prod of products) {
      const hasColors =
        Boolean(prod.hasColors) &&
        Array.isArray(prod.colorVariants) &&
        prod.colorVariants.length > 0;
      const totalQty = hasColors
        ? syncProductFromColorVariants(prod.colorVariants!, prod.sizeType)
            .quantity
        : sumSizeQuantities(prod.sizes, prod.sizeQuantities);
      if (!prod.inStock || totalQty <= 0) {
        const rawProdProd = prod as ProductItem & {
          updatedAt?: string;
          createdAt?: string;
        };
        list.push({
          id: `notif-cat-oos-${prod.id}`,
          category: 'out_of_stock',
          badgeLabel: 'CATALOG OUT OF STOCK',
          badgeTone: 'red',
          title: `${prod.name} (${prod.department.toUpperCase()} · ${prod.category})`,
          detail: `0 total quantity left across all sizes (${prod.sizes.join(', ')})`,
          timestamp:
            rawProdProd.updatedAt ||
            rawProdProd.createdAt ||
            '2026-01-01T00:00:00.000Z',
          productId: prod.id,
        });
      }
    }

    // 5. Admin & Catalog Activity Log (Product Added, Stock Updated, Image Uploaded, Toggles)
    for (const act of adminActivityLog.slice(0, MAX_ADMIN_NOTIFICATIONS)) {
      list.push({
        id: act.id,
        category: 'activity',
        badgeLabel: 'ADMIN ACTIVITY',
        badgeTone: 'zinc',
        title: act.title,
        detail: act.detail,
        timestamp: act.createdAt,
      });
    }

    // Sort newest first, exclude deleted/dismissed IDs (or cleared before clearedAllAt), and enforce strict 35-notification cap
    const dismissedSet = new Set(dismissedNotificationIds);
    const clearedCutoffMs = clearedAllAt
      ? new Date(clearedAllAt).getTime()
      : 0;
    return list
      .filter((item) => {
        if (dismissedSet.has(item.id)) return false;
        if (
          clearedCutoffMs > 0 &&
          new Date(item.timestamp).getTime() <= clearedCutoffMs
        ) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      )
      .slice(0, MAX_ADMIN_NOTIFICATIONS);
  }, [
    orders,
    pendingPreorders,
    products,
    adminActivityLog,
    dismissedNotificationIds,
    clearedAllAt,
    getOrderStockAlerts,
  ]);

  // Auto-delete any old notification metadata beyond the active 35 notifications so no junk data remains in storage
  useEffect(() => {
    const activeIdsSet = new Set(adminNotifications.map((n) => n.id));

    setReadNotificationIds((prev) => {
      const pruned = prev
        .filter((id) => activeIdsSet.has(id))
        .slice(0, MAX_ADMIN_NOTIFICATIONS);
      if (pruned.length !== prev.length) {
        try {
          if (pruned.length === 0) {
            localStorage.removeItem('samo_admin_read_notifs_v1');
          } else {
            localStorage.setItem(
              'samo_admin_read_notifs_v1',
              JSON.stringify(pruned)
            );
          }
        } catch {}
        return pruned;
      }
      return prev;
    });

    setAdminActivityLog((prev) => {
      if (prev.length > MAX_ADMIN_NOTIFICATIONS) {
        const pruned = prev.slice(0, MAX_ADMIN_NOTIFICATIONS);
        try {
          localStorage.setItem(
            'samo_admin_activity_log_v1',
            JSON.stringify(pruned)
          );
        } catch {}
        return pruned;
      }
      return prev;
    });

    setDismissedNotificationIds((prev) => {
      if (prev.length > MAX_ADMIN_NOTIFICATIONS) {
        const pruned = prev.slice(0, MAX_ADMIN_NOTIFICATIONS);
        try {
          localStorage.setItem(
            'samo_admin_dismissed_notifs_v1',
            JSON.stringify(pruned)
          );
        } catch {}
        return pruned;
      }
      return prev;
    });
  }, [adminNotifications]);

  const isNotificationRead = React.useCallback(
    (notif: { id: string; timestamp: string }) => {
      if (readNotificationIds.includes(notif.id)) return true;
      if (markedAllReadAt) {
        const notifMs = new Date(notif.timestamp).getTime();
        const readCutoffMs = new Date(markedAllReadAt).getTime();
        if (!Number.isNaN(notifMs) && !Number.isNaN(readCutoffMs) && notifMs <= readCutoffMs) {
          return true;
        }
      }
      return false;
    },
    [readNotificationIds, markedAllReadAt]
  );

  const unreadNotificationsCount = useMemo(
    () => adminNotifications.filter((n) => !isNotificationRead(n)).length,
    [adminNotifications, isNotificationRead]
  );

  // Trigger Web Audio chime + native browser notification when a new order or out-of-stock alert arrives
  const prevAlertSignatureRef = useRef<string | null>(null);
  useEffect(() => {
    const highPriorityIds = adminNotifications
      .filter((n) => n.category === 'orders' || n.category === 'out_of_stock')
      .map((n) => n.id)
      .join('|');
    if (prevAlertSignatureRef.current === null) {
      prevAlertSignatureRef.current = highPriorityIds;
      return;
    }
    if (
      highPriorityIds &&
      highPriorityIds !== prevAlertSignatureRef.current
    ) {
      const prevSet = new Set(prevAlertSignatureRef.current.split('|'));
      const newlyAdded = adminNotifications.find(
        (n) =>
          (n.category === 'orders' || n.category === 'out_of_stock') &&
          !prevSet.has(n.id)
      );
      prevAlertSignatureRef.current = highPriorityIds;
      if (newlyAdded) {
        playAdminNotificationChime(false);
        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification(`SAMO Admin: ${newlyAdded.badgeLabel}`, {
              body: `${newlyAdded.title} — ${newlyAdded.detail}`,
            });
          } catch {}
        }
      }
    }
  }, [adminNotifications, playAdminNotificationChime]);

  const handleMarkAllNotificationsRead = () => {
    const nowIso = new Date().toISOString();
    const allIds = adminNotifications
      .map((n) => n.id)
      .slice(0, MAX_ADMIN_NOTIFICATIONS);
    setReadNotificationIds(allIds);
    setMarkedAllReadAt(nowIso);
    try {
      localStorage.setItem(
        'samo_admin_read_notifs_v1',
        JSON.stringify(allIds)
      );
      localStorage.setItem('samo_admin_marked_all_read_at_v1', nowIso);
    } catch {}
    if (onUpdateAdminNotificationState) {
      onUpdateAdminNotificationState({
        readIds: allIds,
        dismissedIds: dismissedNotificationIds.slice(
          0,
          MAX_ADMIN_NOTIFICATIONS
        ),
        markedAllReadAt: nowIso,
        ...(clearedAllAt ? { clearedAllAt } : {}),
        updatedAt: nowIso,
      });
    }
  };

  const handleDeleteAllNotifications = () => {
    const nowIso = new Date().toISOString();
    // 1. Permanently wipe stored activity log entries
    setAdminActivityLog([]);
    try {
      localStorage.removeItem('samo_admin_activity_log_v1');
      localStorage.removeItem('samo_admin_read_notifs_v1');
      localStorage.setItem('samo_admin_marked_all_read_at_v1', nowIso);
      localStorage.setItem('samo_admin_cleared_all_at_v1', nowIso);
    } catch {}
    setReadNotificationIds([]);
    setMarkedAllReadAt(nowIso);
    setClearedAllAt(nowIso);

    // 2. Dismiss any currently listed order/stock notification IDs (capped at 35)
    const nonActivityIds = adminNotifications
      .filter((n) => n.category !== 'activity')
      .map((n) => n.id);
    const nextDismissed = Array.from(
      new Set([...nonActivityIds, ...dismissedNotificationIds])
    ).slice(0, MAX_ADMIN_NOTIFICATIONS);
    setDismissedNotificationIds(nextDismissed);
    try {
      if (nextDismissed.length === 0) {
        localStorage.removeItem('samo_admin_dismissed_notifs_v1');
      } else {
        localStorage.setItem(
          'samo_admin_dismissed_notifs_v1',
          JSON.stringify(nextDismissed)
        );
      }
    } catch {}
    if (onUpdateAdminNotificationState) {
      onUpdateAdminNotificationState({
        readIds: [],
        dismissedIds: nextDismissed,
        markedAllReadAt: nowIso,
        clearedAllAt: nowIso,
        updatedAt: nowIso,
      });
    }
    setConfirmDeleteAllNotifications(false);
  };

  const [localSizeConfig, setLocalSizeConfig] = useState<SizeGuideConfig>(
    () => sizeGuideConfig || DEFAULT_SIZE_GUIDE_CONFIG
  );
  useEffect(() => {
    setLocalSizeConfig(sizeGuideConfig || DEFAULT_SIZE_GUIDE_CONFIG);
  }, [sizeGuideConfig]);

  const currentSizeConfig = localSizeConfig;

  const handleUpdateCurrentSizeConfig = (
    next: SizeGuideConfig,
    feedbackText = 'Size Guide updated.',
    persistImmediately = true
  ) => {
    setLocalSizeConfig(next);
    if (persistImmediately) {
      if (onUpdateSizeGuideConfig) {
        onUpdateSizeGuideConfig(next);
      }
      setSizeGuideFeedback(feedbackText);
      setTimeout(() => setSizeGuideFeedback(''), 4000);
    }
  };

  const handleToggleMasterSizeGuide = () => {
    handleUpdateCurrentSizeConfig(
      {
        ...currentSizeConfig,
        masterEnabled: !currentSizeConfig.masterEnabled,
      },
      currentSizeConfig.masterEnabled
        ? 'Size Guides hidden on live website.'
        : 'Size Guides enabled on live website.'
    );
  };

  const handleToggleGuide = (
    guideKey: 'topsGuideEnabled' | 'trousersGuideEnabled' | 'fitNoteEnabled'
  ) => {
    handleUpdateCurrentSizeConfig({
      ...currentSizeConfig,
      [guideKey]: !currentSizeConfig[guideKey],
    });
  };

  const handleUpdateTableTitle = (
    guideId: 'tops_guide' | 'trousers_guide',
    title: string
  ) => {
    const table = currentSizeConfig.tables[guideId];
    handleUpdateCurrentSizeConfig(
      {
        ...currentSizeConfig,
        tables: {
          ...currentSizeConfig.tables,
          [guideId]: {
            ...table,
            title,
          },
        },
      },
      'Size Guide updated.',
      false
    );
  };

  const handleUpdateTableCell = (
    guideId: 'tops_guide' | 'trousers_guide',
    rowIdx: number,
    colIdx: number,
    val: string
  ) => {
    const table = currentSizeConfig.tables[guideId];
    const newRows = table.rows.map((r, rI) =>
      rI === rowIdx
        ? r.map((c, cI) => (cI === colIdx ? val : c))
        : [...r]
    );
    handleUpdateCurrentSizeConfig(
      {
        ...currentSizeConfig,
        tables: {
          ...currentSizeConfig.tables,
          [guideId]: {
            ...table,
            rows: newRows,
          },
        },
      },
      'Size Guide updated.',
      false
    );
  };

  const handleUpdateColumnName = (
    guideId: 'tops_guide' | 'trousers_guide',
    colIdx: number,
    val: string
  ) => {
    const table = currentSizeConfig.tables[guideId];
    const newCols = table.columns.map((c, cI) => (cI === colIdx ? val : c));
    handleUpdateCurrentSizeConfig(
      {
        ...currentSizeConfig,
        tables: {
          ...currentSizeConfig.tables,
          [guideId]: {
            ...table,
            columns: newCols,
          },
        },
      },
      'Size Guide updated.',
      false
    );
  };

  const handleAddTableRow = (guideId: 'tops_guide' | 'trousers_guide') => {
    const table = currentSizeConfig.tables[guideId];
    const emptyRow = new Array(table.columns.length).fill('');
    handleUpdateCurrentSizeConfig(
      {
        ...currentSizeConfig,
        tables: {
          ...currentSizeConfig.tables,
          [guideId]: {
            ...table,
            rows: [...table.rows, emptyRow],
          },
        },
      },
      'Added new size row.'
    );
  };

  const handleDeleteTableRow = (
    guideId: 'tops_guide' | 'trousers_guide',
    rowIdx: number
  ) => {
    const table = currentSizeConfig.tables[guideId];
    if (table.rows.length <= 1) return;
    const newRows = table.rows.filter((_, idx) => idx !== rowIdx);
    handleUpdateCurrentSizeConfig(
      {
        ...currentSizeConfig,
        tables: {
          ...currentSizeConfig.tables,
          [guideId]: {
            ...table,
            rows: newRows,
          },
        },
      },
      'Removed size row.'
    );
  };

  const handleAddTableColumn = (
    guideId: 'tops_guide' | 'trousers_guide',
    colName: string
  ) => {
    const clean = colName.trim();
    if (!clean) return;
    const table = currentSizeConfig.tables[guideId];
    const newCols = [...table.columns, clean];
    const newRows = table.rows.map((r) => [...r, '']);
    handleUpdateCurrentSizeConfig(
      {
        ...currentSizeConfig,
        tables: {
          ...currentSizeConfig.tables,
          [guideId]: {
            ...table,
            columns: newCols,
            rows: newRows,
          },
        },
      },
      `Added column "${clean}".`
    );
    setNewColumnInput('');
  };

  const handleDeleteTableColumn = (
    guideId: 'tops_guide' | 'trousers_guide',
    colIdx: number
  ) => {
    const table = currentSizeConfig.tables[guideId];
    if (table.columns.length <= 2) return;
    const colName = table.columns[colIdx];
    const newCols = table.columns.filter((_, idx) => idx !== colIdx);
    const newRows = table.rows.map((r) =>
      r.filter((_, idx) => idx !== colIdx)
    );
    handleUpdateCurrentSizeConfig(
      {
        ...currentSizeConfig,
        tables: {
          ...currentSizeConfig.tables,
          [guideId]: {
            ...table,
            columns: newCols,
            rows: newRows,
          },
        },
      },
      `Deleted column "${colName}".`
    );
  };

  const handleResetToDefaults = () => {
    if (
      window.confirm(
        'Reset all size guides and measurement tables to SAMO verified defaults? Any custom sizes or table edits will be restored.'
      )
    ) {
      handleUpdateCurrentSizeConfig(
        mergeSizeGuideConfig(null),
        '✓ Size guides successfully restored to verified defaults.'
      );
    }
  };

  // Quick Categories with item counts (Women + Kids)
  const quickCategoriesWithCounts = useMemo(() => {
    const womenCats = getCategoriesByDepartment(categories, 'women');
    const kidsCats = getCategoriesByDepartment(categories, 'kids');
    const combined = [...womenCats, ...kidsCats];

    return combined.map((cat) => {
      const count = products.filter((p) => {
        if (p.department !== cat.department) return false;
        const pCat =
          p.department === 'kids'
            ? normalizeKidsCategoryName(p.category).toLowerCase()
            : p.category.trim().toLowerCase();
        if (
          cat.department === 'women' &&
          cat.name.toLowerCase() === 'full set' &&
          p.isFullSet
        ) {
          return true;
        }
        return pCat === cat.name.toLowerCase();
      }).length;
      return {
        ...cat,
        count,
      };
    });
  }, [categories, products]);

  // Filtered Products for the Products List (matching Quick Category, Department, All/Out-of-Stock tab, and Search)
  const displayedAdminProducts = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    return products.filter((prod) => {
      const hasColors =
        Boolean(prod.hasColors) &&
        Array.isArray(prod.colorVariants) &&
        prod.colorVariants.length > 0;
      const totalQty = hasColors
        ? syncProductFromColorVariants(prod.colorVariants!, prod.sizeType)
            .quantity
        : sumSizeQuantities(prod.sizes, prod.sizeQuantities);
      const isItemOutOfStock = totalQty <= 0 || !prod.inStock;

      if (productStockFilter === 'out-of-stock' && !isItemOutOfStock) {
        return false;
      }
      if (
        selectedDeptFilter !== 'all' &&
        prod.department !== selectedDeptFilter
      ) {
        return false;
      }
      if (selectedQuickCategory !== 'all') {
        const [targetDept, targetCatName] = selectedQuickCategory.split('::');
        if (targetDept && prod.department !== targetDept) return false;
        const prodCatNorm =
          prod.department === 'kids'
            ? normalizeKidsCategoryName(prod.category).toLowerCase()
            : prod.category.trim().toLowerCase();
        const isFullSetMatch =
          targetCatName?.toLowerCase() === 'full set' &&
          prod.department === 'women' &&
          Boolean(prod.isFullSet);
        if (
          !isFullSetMatch &&
          prodCatNorm !== (targetCatName || '').toLowerCase()
        ) {
          return false;
        }
      }
      if (q) {
        const hay =
          `${prod.name} ${prod.category} ${prod.department} ${prod.style} ${(prod.materials || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    products,
    productStockFilter,
    selectedDeptFilter,
    selectedQuickCategory,
    globalSearchQuery,
  ]);

  const outOfStockCount = useMemo(
    () =>
      products.filter((prod) => {
        const hasColors =
          Boolean(prod.hasColors) &&
          Array.isArray(prod.colorVariants) &&
          prod.colorVariants.length > 0;
        const totalQty = hasColors
          ? syncProductFromColorVariants(prod.colorVariants!, prod.sizeType)
              .quantity
          : sumSizeQuantities(prod.sizes, prod.sizeQuantities);
        return totalQty <= 0 || !prod.inStock;
      }).length,
    [products]
  );

  useEffect(() => {
    if (!editingProductId) {
      setEditingProductDraft(null);
      setEditMaterialsOpen(false);
      setDraftUploadedR2Urls([]);
      setProductPendingSave(null);
      setDiscardDraftConfirmOpen(false);
      return;
    }
    const target = products.find((p) => p.id === editingProductId);
    if (!target) {
      setEditingProductDraft(null);
      setEditMaterialsOpen(false);
      setDraftUploadedR2Urls([]);
      setProductPendingSave(null);
      setDiscardDraftConfirmOpen(false);
      return;
    }
    setEditingProductDraft((prev) => {
      if (prev && prev.id === editingProductId) {
        return prev;
      }
      setEditMaterialsOpen(
        Array.isArray(target.materials) && target.materials.length > 0
      );
      setDraftUploadedR2Urls([]);
      setProductPendingSave(null);
      setDiscardDraftConfirmOpen(false);
      const paddedGallery = [
        target.galleryUrls?.[0] || '',
        target.galleryUrls?.[1] || '',
        target.galleryUrls?.[2] || '',
      ];
      return {
        ...target,
        materials: Array.isArray(target.materials) ? [...target.materials] : [],
        sizes: Array.isArray(target.sizes) ? [...target.sizes] : [],
        sizeQuantities: { ...(target.sizeQuantities || {}) },
        galleryUrls: paddedGallery,
        colorVariants: Array.isArray(target.colorVariants)
          ? target.colorVariants.map((cv) => ({
              ...cv,
              sizes: Array.isArray(cv.sizes) ? [...cv.sizes] : [],
              sizeQuantities: { ...(cv.sizeQuantities || {}) },
              galleryUrls: [
                cv.galleryUrls?.[0] || '',
                cv.galleryUrls?.[1] || '',
                cv.galleryUrls?.[2] || '',
              ],
            }))
          : [],
        setItems: Array.isArray(target.setItems)
          ? target.setItems.map((si) => ({
              ...si,
              sizes: Array.isArray(si.sizes) ? [...si.sizes] : [],
              sizeQuantities: { ...(si.sizeQuantities || {}) },
              selectedColors: Array.isArray(si.selectedColors)
                ? [...si.selectedColors]
                : undefined,
            }))
          : undefined,
      };
    });
  }, [editingProductId, products]);

  const editingProduct = editingProductDraft;

  // LOCKED GATE IF NOT YET AUTHENTICATED
  if (!isAuthorized) {
    return (
      <div className="samo-admin-root samo-admin-dark min-h-screen bg-[#0E0E10] text-white flex flex-col justify-between p-6 md:p-12">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-6">
          <div className="flex items-center gap-3">
            <span className="font-display text-2xl font-extrabold tracking-[0.16em] uppercase">
              SAMO
            </span>
            <span className="text-xs text-zinc-400 uppercase tracking-widest">
              /admin · Restricted SAMO Portal
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateHome('/home')}
              className="flex items-center gap-2 text-xs uppercase tracking-widest text-zinc-300 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to /home</span>
            </button>
          </div>
        </div>

        <div className="max-w-md w-full mx-auto my-8 sm:my-12 p-5 sm:p-8 bg-[#18181C] border border-zinc-800 rounded-2xl space-y-6">
          <div className="flex items-center gap-3 text-white">
            <ShieldCheck className="w-6 h-6 shrink-0" />
            <div>
              <h1 className="font-display text-base sm:text-lg font-extrabold tracking-[0.12em] uppercase">
                SAMO Admin Authentication
              </h1>
              <p className="text-xs text-zinc-400">
                Restricted to Authorized SAMO Administration Accounts
              </p>
            </div>
          </div>

          {currentUser && !isAuthorized && (
            adminAuthStatus === 'checking' || adminAuthStatus === 'idle' ? (
              <div className="p-3.5 bg-zinc-900/80 border border-zinc-700 rounded-xl text-xs text-zinc-200 space-y-1.5">
                <p className="font-bold uppercase tracking-wider">
                  Verifying Admin Access: {currentUser.email}
                </p>
                <p className="text-zinc-400">
                  Confirming your account with SAMO server authorization...
                </p>
              </div>
            ) : adminAuthStatus === 'error' ? (
              <div className="p-3.5 bg-amber-950/60 border border-amber-700 rounded-xl text-xs text-amber-200 space-y-1.5">
                <p className="font-bold uppercase tracking-wider">
                  Unable to Verify Admin Access
                </p>
                <p>
                  Could not reach the authorization server for{' '}
                  <code>{currentUser.email}</code>. Please click Sign In below to
                  retry.
                </p>
              </div>
            ) : (
              <div className="p-3.5 bg-red-950/60 border border-red-700 rounded-xl text-xs text-red-200 space-y-2">
                <p className="font-bold uppercase tracking-wider">
                  Unauthorized Account: {currentUser.email}
                </p>
                <p>
                  Only authorized SAMO administration accounts verified in the
                  database can access <code>/admin</code>.
                </p>
              </div>
            )
          )}

          {authError && (
            <div className="p-3 bg-amber-950/60 border border-amber-700 rounded-xl text-xs text-amber-200">
              {authError}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={async () => {
                setAuthError('');
                try {
                  await onGoogleSignIn();
                } catch (err) {
                  setAuthError(
                    err instanceof Error
                      ? err.message
                      : 'Google Sign-In popup could not complete in this window.'
                  );
                }
              }}
              className="w-full py-3.5 px-4 bg-white text-zinc-950 rounded-xl text-xs font-bold tracking-[0.12em] uppercase hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              Sign In with Google (Authorized Admin)
            </button>
          </div>

          <p className="text-[11px] text-zinc-500 leading-relaxed">
            This portal is isolated to <code>samoweave.com/admin</code> and hidden
            from public storefront navigation.
          </p>
        </div>

        <div className="text-center text-[11px] text-zinc-600 uppercase tracking-widest">
          SAMO Security Active
        </div>
      </div>
    );
  }

  const navItems: {
    id: AdminSectionTab;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      shortLabel: 'Dashboard',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'items',
      label: 'Items & Products',
      shortLabel: 'Products',
      icon: <Package className="w-4 h-4 shrink-0" />,
      badge: products.length,
    },
    {
      id: 'categories',
      label: 'Categories & Feed Banners',
      shortLabel: 'Categories',
      icon: <FolderTree className="w-4 h-4 shrink-0" />,
      badge: categories.length,
    },
    {
      id: 'banners',
      label: 'Site Banners & Video',
      shortLabel: 'Banners',
      icon: <Film className="w-4 h-4 shrink-0" />,
      badge: 6,
    },
    {
      id: 'runway',
      label: 'The Runway',
      shortLabel: 'Runway',
      icon: <Layers className="w-4 h-4 shrink-0" />,
      badge: (localSiteBanners.runwayConfig || DEFAULT_RUNWAY_CONFIG).looks.length,
    },
    {
      id: 'orders',
      label: 'Client Orders',
      shortLabel: 'Orders',
      icon: <ShoppingBag className="w-4 h-4 shrink-0" />,
      badge: pendingOrders.length > 0 ? pendingOrders.length : orders.length,
    },
    {
      id: 'preorders',
      label: 'Preorders Alerts',
      shortLabel: 'Preorders',
      icon: <BellRing className="w-4 h-4 shrink-0" />,
      badge:
        pendingPreorders.length > 0
          ? pendingPreorders.length
          : validPreorders.length,
    },
    {
      id: 'promos',
      label: 'Promo Codes',
      shortLabel: 'Promos',
      icon: <Tag className="w-4 h-4 shrink-0" />,
      badge: promoCodes.length,
    },
    {
      id: 'newsletter',
      label: 'SAMO Newsletter',
      shortLabel: 'Newsletter',
      icon: <Mail className="w-4 h-4 shrink-0" />,
      badge: newsletterSubscribers.length,
    },
    {
      id: 'seo',
      label: 'SEO & Metadata',
      shortLabel: 'SEO',
      icon: <Globe className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'size_guides',
      label: 'Size Guides',
      shortLabel: 'Sizes',
      icon: <Ruler className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'toggles',
      label: 'Store Quick Toggles',
      shortLabel: 'Toggles',
      icon: <Sparkles className="w-4 h-4 shrink-0" />,
      badge: 6,
    },
    {
      id: 'admins',
      label: 'Admin Access',
      shortLabel: 'Admins',
      icon: <Users className="w-4 h-4 shrink-0" />,
      badge: admins.length,
    },
  ];

  const activeNavMeta =
    navItems.find((n) => n.id === activeTab) || navItems[0];

  const handleSelectNav = (tab: AdminSectionTab) => {
    setActiveTab(tab);
    setMobileSidebarOpen(false);
  };

  // Reusable Product List Row Component (matching Reference Image: Thumbnail + Name/Category + Price + Stacked Out of stock / On Off Toggles + Edit + Delete)
  const renderProductRow = (prod: ProductItem) => {
    const hasColors =
      Boolean(prod.hasColors) &&
      Array.isArray(prod.colorVariants) &&
      prod.colorVariants.length > 0;
    const totalQty = hasColors
      ? syncProductFromColorVariants(prod.colorVariants!, prod.sizeType)
          .quantity
      : sumSizeQuantities(prod.sizes, prod.sizeQuantities);
    const isItemInStock = Boolean(prod.inStock) && totalQty > 0;
    const isItemVisibleOnStore = !prod.hiddenFromStore;
    const pricing = getEffectiveProductPrice(prod);

    return (
      <div
        key={prod.id}
        className={`py-3.5 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:bg-zinc-800/35 transition-colors ${
          !isItemVisibleOnStore ? 'opacity-75' : ''
        }`}
      >
        {/* Left: Thumbnail + Product Name + Category */}
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div className="w-12 h-14 rounded-lg overflow-hidden bg-zinc-800 border border-zinc-700/80 shrink-0">
            <ProductImage
              src={prod.imageUrl}
              alt={prod.name}
              category={prod.category}
              styleType={prod.style}
              compact={true}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs sm:text-sm font-semibold text-white truncate">
              {prod.name}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400 mt-0.5">
              {(() => {
                const rowRef = formatGarmentCodeRef(
                  resolveProductGarmentCode(prod, { allProducts: products })
                );
                return rowRef ? (
                  <>
                    <span className="font-mono-tabular text-zinc-300 font-medium">
                      {rowRef}
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                ) : null;
              })()}
              <span className="capitalize">{prod.department}</span>
              <span aria-hidden="true">·</span>
              <span>{prod.category}</span>
              {prod.isNewArrival && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-zinc-200 font-medium">New Arrival</span>
                </>
              )}
              {prod.isFullSet && prod.department === 'women' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-zinc-200 font-medium">Full Set</span>
                </>
              )}
              {!isItemInStock && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-red-400 font-semibold">
                    Out of Stock
                  </span>
                </>
              )}
              {!isItemVisibleOnStore && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-400 font-semibold">
                    Hidden
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: Price + Stacked (Out of stock / On Off) Toggle Switches + Edit Pencil + Delete Trash */}
        <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-5 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-zinc-800/70 shrink-0">
          <div className="text-left sm:text-right font-mono-tabular min-w-[68px] sm:min-w-[76px]">
            <div className="text-xs sm:text-sm font-bold text-white">
              ${pricing.effectivePrice.toLocaleString()}
            </div>
            {pricing.hasDiscount ? (
              <div className="text-[10px] text-emerald-400">
                <span className="line-through text-zinc-500 mr-1">
                  ${pricing.originalPrice.toLocaleString()}
                </span>
                {pricing.discountBadge}
              </div>
            ) : (
              <div className="text-[10px] text-zinc-500">
                Stock: {isItemInStock ? totalQty : 0}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Stacked Toggles Column: Top = "Out of stock", Bottom = "On / Off" */}
            <div className="flex flex-col gap-1.5 items-end">
              {/* Top Toggle: Out of stock */}
              <div className="flex items-center justify-end gap-2">
                <span className="text-[10px] font-medium text-zinc-400 whitespace-nowrap select-none">
                  Out of stock
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isItemInStock}
                  aria-label={`Out of stock toggle for ${prod.name}`}
                  title={
                    isItemInStock
                      ? 'In Stock (Click to mark Out of Stock on website)'
                      : 'Out of Stock (Click to mark In Stock on website)'
                  }
                  onClick={() => onToggleProductStock(prod.id, !isItemInStock)}
                  className={`relative inline-flex h-5 w-9 sm:h-5 sm:w-10 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 items-center ${
                    isItemInStock
                      ? 'bg-white border-white'
                      : 'bg-zinc-800 border-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform duration-200 ${
                      isItemInStock
                        ? 'translate-x-4 sm:translate-x-5 bg-zinc-950'
                        : 'translate-x-0.5 bg-zinc-400'
                    }`}
                  />
                </button>
              </div>

              {/* Bottom Toggle: On / Off (Hides or shows product completely on website) */}
              <div className="flex items-center justify-end gap-2">
                <span className="text-[10px] font-medium text-zinc-400 whitespace-nowrap select-none">
                  On / Off
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isItemVisibleOnStore}
                  aria-label={`On / Off visibility toggle for ${prod.name}`}
                  title={
                    isItemVisibleOnStore
                      ? 'Product ON (Visible on website — click to hide completely)'
                      : 'Product OFF (Hidden from website — click to show on website)'
                  }
                  onClick={() =>
                    onToggleProductVisibility?.(prod.id, !isItemVisibleOnStore)
                  }
                  className={`relative inline-flex h-5 w-9 sm:h-5 sm:w-10 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 items-center ${
                    isItemVisibleOnStore
                      ? 'bg-emerald-500 border-emerald-400'
                      : 'bg-zinc-800 border-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform duration-200 ${
                      isItemVisibleOnStore
                        ? 'translate-x-4 sm:translate-x-5 bg-zinc-950'
                        : 'translate-x-0.5 bg-zinc-400'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Edit Item Button */}
            <button
              type="button"
              onClick={() => {
                setEditProdPriceInputs((prev) => ({
                  ...prev,
                  [prod.id]: String(prod.price),
                }));
                setEditingProductId(prod.id);
              }}
              aria-label={`Edit product ${prod.name}`}
              title="Edit Product Details, Sizes & Photos"
              className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 border border-transparent hover:border-zinc-700 transition-colors cursor-pointer"
            >
              <Pencil className="w-4 h-4" />
            </button>

            {/* Delete Item Button (Opens "Are you sure you want to delete?" Popup) */}
            <button
              type="button"
              onClick={() => setProductPendingDelete(prod)}
              aria-label={`Delete product ${prod.name}`}
              title="Delete Product"
              className="p-2 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-950/40 border border-transparent hover:border-red-800/60 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="samo-admin-root samo-admin-dark min-h-screen bg-[#0E0E10] text-zinc-100 flex flex-col lg:flex-row pb-[calc(5rem+env(safe-area-inset-bottom,0px))] lg:pb-0 transition-colors duration-200">
      {/* MOBILE SLIDE-OVER SIDEBAR DRAWER BACKDROP */}
      {mobileSidebarOpen && (
        <div
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* LEFT SIDEBAR NAVIGATION (Matches Reference Image Layout & SAMO Colors) */}
      <aside
        className={`w-64 bg-[#141417] border-r border-zinc-800/90 flex-col justify-between shrink-0 transition-all duration-200 ${
          mobileSidebarOpen
            ? 'flex fixed inset-y-0 left-0 z-50 h-screen shadow-2xl'
            : desktopSidebarOpen
            ? 'hidden lg:flex lg:sticky lg:top-0 lg:h-screen'
            : 'hidden'
        }`}
      >
        <div className="p-5 space-y-5 overflow-y-auto flex-1 [scrollbar-width:thin] [scrollbar-color:#27272a_transparent] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-zinc-800 hover:[&::-webkit-scrollbar-thumb]:bg-zinc-700 [&::-webkit-scrollbar-thumb]:rounded-full">
          {/* Brand Lockup */}
          <div className="flex items-center justify-between px-2 pt-1">
            <button
              type="button"
              onClick={() => handleSelectNav('dashboard')}
              className="text-left group cursor-pointer"
            >
              <span className="font-display text-2xl font-extrabold tracking-[0.18em] uppercase text-white block">
                SAMO
              </span>
              <span className="text-[10px] font-mono-tabular uppercase tracking-[0.2em] text-zinc-400 block mt-0.5">
                Weave Admin
              </span>
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDesktopSidebarOpen(false)}
                aria-label="Hide desktop navigation sidebar"
                title="Hide Navigation Sidebar"
                className="hidden lg:inline-flex p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800/80 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                aria-label="Close navigation menu"
                className="lg:hidden p-2 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Mobile Compact Live Website Button */}
          <div className="lg:hidden px-1">
            <button
              type="button"
              onClick={() => {
                setMobileSidebarOpen(false);
                onNavigateHome('/home');
              }}
              data-testid="admin-mobile-live-website-btn"
              className="w-full px-2.5 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Live website</span>
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1" aria-label="Admin Sidebar Navigation">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-admin-tab={item.id}
                  onClick={() => handleSelectNav(item.id)}
                  className={`w-full px-3.5 py-3 rounded-xl text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                    isActive
                      ? 'bg-zinc-800/90 text-white border-l-2 border-white shadow-xs'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-900/80'
                  }`}
                >
                  <span className="flex items-center gap-3 truncate">
                    <span
                      className={isActive ? 'text-white' : 'text-zinc-400'}
                    >
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && (
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono-tabular rounded-full ${
                        isActive
                          ? 'bg-white text-zinc-950 font-bold'
                          : 'bg-zinc-800 text-zinc-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Storefront & Logout Actions */}
        <div className="p-3.5 border-t border-zinc-800/80 space-y-1.5">
          <button
            type="button"
            onClick={() => onNavigateHome('/home')}
            className="w-full px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-[11px] font-semibold flex items-center gap-2 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Live website</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="w-full px-3.5 py-2.5 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-900 text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT VIEWPORT */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* TOP HEADER BAR (Matches Reference Image: Breadcrumb Left, Search + Theme Toggle + Bell + Admin Profile Right) */}
        <header className="sticky top-0 z-30 bg-[#0E0E10]/95 backdrop-blur-md border-b border-zinc-800/80 px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            {/* Left: Hamburger (Mobile & Desktop Sidebar Toggle) + Breadcrumb */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                aria-label="Open admin menu"
                className="lg:hidden p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-200 hover:text-white cursor-pointer shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setDesktopSidebarOpen((prev) => !prev)}
                aria-label={
                  desktopSidebarOpen
                    ? 'Hide navigation sidebar'
                    : 'Show navigation sidebar'
                }
                title={
                  desktopSidebarOpen
                    ? 'Hide Navigation Sidebar'
                    : 'Show Navigation Sidebar'
                }
                data-testid="admin-desktop-sidebar-toggle"
                className="hidden lg:inline-flex items-center justify-center p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2 text-xs sm:text-sm truncate">
                <span className="text-zinc-500 hidden sm:inline">
                  Dashboard
                </span>
                <span className="text-zinc-600 hidden sm:inline">/</span>
                <span className="font-semibold text-white truncate">
                  {activeNavMeta.label}
                </span>
              </div>
            </div>

            {/* Right: Search Bar + Notification Bell + Admin Profile */}
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="relative w-32 sm:w-60">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={globalSearchQuery}
                  onChange={(e) => setGlobalSearchQuery(e.target.value)}
                  placeholder="Search items..."
                  aria-label="Search admin products"
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#18181C] border border-zinc-800 rounded-lg text-white placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none"
                />
              </div>

              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setIsNotificationCenterOpen((prev) => !prev)}
                  aria-label="Open Admin Notification Center"
                  aria-expanded={isNotificationCenterOpen}
                  data-testid="admin-notification-bell-btn"
                  title="Admin Notification Center (Orders, Out-of-Stock Alerts & Activity)"
                  className={`relative p-2 rounded-lg border cursor-pointer shrink-0 transition-colors ${
                    isNotificationCenterOpen
                      ? 'bg-zinc-800 border-zinc-600 text-white'
                      : 'bg-[#18181C] border-zinc-800 text-zinc-300 hover:text-white'
                  }`}
                >
                  <BellRing className="w-4 h-4" />
                  {unreadNotificationsCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-white text-zinc-950 text-[9px] font-bold flex items-center justify-center">
                      {unreadNotificationsCount > 99
                        ? '99+'
                        : unreadNotificationsCount}
                    </span>
                  )}
                </button>

                {/* ===============================================================
                    ANCHORED ADMIN NOTIFICATION CENTER POPOVER (Below Bell Icon)
                   =============================================================== */}
                {isNotificationCenterOpen && (
                  <>
                    {/* Invisible click-outside backdrop */}
                    <div
                      className="fixed inset-0 z-[65] bg-black/35 sm:bg-transparent"
                      onClick={() => setIsNotificationCenterOpen(false)}
                    />

                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="admin-notification-center-title"
                      data-testid="admin-notification-center-modal"
                      onClick={(e) => e.stopPropagation()}
                      className="fixed top-14 left-3 right-3 sm:absolute sm:top-full sm:left-auto sm:right-0 sm:mt-2.5 sm:w-[430px] z-[70] bg-[#18181C] border border-zinc-700 rounded-2xl shadow-2xl flex flex-col max-h-[78vh] sm:max-h-[540px]"
                    >
                      {/* Top-Right Caret Pointer Connected to the Bell Icon */}
                      <span
                        aria-hidden="true"
                        className="hidden sm:block absolute -top-1.5 right-3 w-3 h-3 bg-[#18181C] border-l border-t border-zinc-700 rotate-45 pointer-events-none"
                      />

                      {/* Header */}
                      <div className="px-4 py-3.5 border-b border-zinc-800 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-zinc-900 border border-zinc-700 flex items-center justify-center text-white shrink-0">
                            <BellRing className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <h3
                              id="admin-notification-center-title"
                              className="text-xs sm:text-sm font-bold text-white truncate"
                            >
                              Notifications
                            </h3>
                            <p className="text-[10px] text-zinc-400 truncate">
                              Out-of-Stock Alerts, Orders &amp; Admin Activity
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {unreadNotificationsCount > 0 && (
                            <button
                              type="button"
                              onClick={handleMarkAllNotificationsRead}
                              className="text-[10px] font-semibold text-zinc-300 hover:text-white underline cursor-pointer"
                            >
                              Mark all read
                            </button>
                          )}
                          {adminNotifications.length > 0 && (
                            <button
                              type="button"
                              data-testid="admin-notif-delete-all-btn"
                              onClick={() =>
                                setConfirmDeleteAllNotifications(true)
                              }
                              className="px-2 py-1 rounded-md bg-red-950/60 hover:bg-red-900/80 border border-red-800/70 text-red-200 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete All</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteAllNotifications(false);
                              setIsNotificationCenterOpen(false);
                            }}
                            aria-label="Close Notification Center"
                            className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Inline "Are you sure?" Delete All Confirmation Banner */}
                      {confirmDeleteAllNotifications && (
                        <div
                          data-testid="admin-notif-delete-all-confirm"
                          className="px-4 py-3 bg-red-950/90 border-b border-red-800/80 flex flex-wrap items-center justify-between gap-2.5"
                        >
                          <div className="flex items-center gap-2 text-xs font-bold text-red-100">
                            <AlertTriangle className="w-3.5 h-3.5 text-red-300 shrink-0" />
                            <span>
                              Are you sure you want to delete all notifications?
                            </span>
                          </div>
                          <div className="flex items-center gap-2 ml-auto">
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteAllNotifications(false)
                              }
                              className="px-2.5 py-1 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              data-testid="admin-notif-confirm-delete-all-yes"
                              onClick={handleDeleteAllNotifications}
                              className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                            >
                              Yes, Delete All
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Sound ON/OFF Toggle + 3 Selectable Sound Presets */}
                      <div className="px-4 py-2.5 bg-zinc-900/75 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const next = !soundAlertsEnabled;
                            setSoundAlertsEnabled(next);
                            try {
                              localStorage.setItem(
                                'samo_admin_sound_alerts_v1',
                                next ? 'true' : 'false'
                              );
                            } catch {}
                            if (next) {
                              playAdminNotificationChime(true, soundPreset);
                            }
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                            soundAlertsEnabled
                              ? 'bg-emerald-950/80 border-emerald-700/80 text-emerald-300'
                              : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                          }`}
                        >
                          Sound: {soundAlertsEnabled ? 'ON' : 'OFF'}
                        </button>

                        {/* 3-Sound Selector (Select + Instant Preview) */}
                        <div
                          role="group"
                          aria-label="Select notification sound tone"
                          className="inline-flex items-center rounded-lg bg-zinc-950/90 p-0.5 border border-zinc-800 gap-0.5"
                        >
                          {(
                            [
                              { id: 'tone1', label: 'Tone 1' },
                              { id: 'tone2', label: 'Tone 2' },
                              { id: 'tone3', label: 'Tone 3' },
                            ] as const
                          ).map((preset) => {
                            const isSelected = soundPreset === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                data-testid={`admin-sound-preset-${preset.id}`}
                                onClick={() => {
                                  setSoundPreset(preset.id);
                                  try {
                                    localStorage.setItem(
                                      'samo_admin_sound_preset_v1',
                                      preset.id
                                    );
                                  } catch {}
                                  playAdminNotificationChime(true, preset.id);
                                  if (
                                    typeof window !== 'undefined' &&
                                    'Notification' in window &&
                                    Notification.permission === 'default'
                                  ) {
                                    Notification.requestPermission().catch(
                                      () => {}
                                    );
                                  }
                                }}
                                className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                                  isSelected
                                    ? 'bg-white text-zinc-950 shadow-xs'
                                    : 'text-zinc-400 hover:text-white'
                                }`}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 4-Column Segmented Filter Tabs (Zero Horizontal Scrollbar) */}
                      <div className="px-3.5 py-2 border-b border-zinc-800 grid grid-cols-4 gap-1">
                        {(
                          [
                            {
                              id: 'all',
                              label: 'All',
                              count: adminNotifications.length,
                            },
                            {
                              id: 'out_of_stock',
                              label: 'Out Stock',
                              count: adminNotifications.filter(
                                (n) => n.category === 'out_of_stock'
                              ).length,
                            },
                            {
                              id: 'orders',
                              label: 'Orders',
                              count: adminNotifications.filter(
                                (n) => n.category === 'orders'
                              ).length,
                            },
                            {
                              id: 'activity',
                              label: 'Activity',
                              count: adminNotifications.filter(
                                (n) => n.category === 'activity'
                              ).length,
                            },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setNotificationFilter(tab.id)}
                            className={`px-1.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider text-center truncate cursor-pointer transition-colors ${
                              notificationFilter === tab.id
                                ? 'bg-white text-zinc-950'
                                : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                            }`}
                          >
                            {tab.label} ({tab.count})
                          </button>
                        ))}
                      </div>

                      {/* Notification Items List (Sleek Minimal Dark Scrollbar, Zero Scroll Arrows) */}
                      <div className="divide-y divide-zinc-800/80 overflow-y-auto flex-1 [scrollbar-width:thin] [scrollbar-color:#3f3f46_transparent] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-zinc-700 [&::-webkit-scrollbar-thumb]:rounded-full">
                        {adminNotifications.filter((n) =>
                          notificationFilter === 'all'
                            ? true
                            : n.category === notificationFilter
                        ).length === 0 ? (
                          <div className="p-8 text-center text-xs text-zinc-400 uppercase tracking-wider">
                            No notifications in this view.
                          </div>
                        ) : (
                          adminNotifications
                            .filter((n) =>
                              notificationFilter === 'all'
                                ? true
                                : n.category === notificationFilter
                            )
                            .map((notif) => {
                              const isUnread = !isNotificationRead(notif);
                              return (
                                <div
                                  key={notif.id}
                                  className={`p-3.5 space-y-1.5 transition-colors ${
                                    isUnread ? 'bg-zinc-900/50' : 'bg-[#18181C]'
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span
                                      className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border ${
                                        notif.badgeTone === 'red'
                                          ? 'bg-red-950/90 border-red-700/80 text-red-200'
                                          : notif.badgeTone === 'amber'
                                          ? 'bg-amber-950/90 border-amber-700/80 text-amber-200'
                                          : notif.badgeTone === 'emerald'
                                          ? 'bg-emerald-950/90 border-emerald-700/80 text-emerald-200'
                                          : 'bg-zinc-800 border-zinc-700 text-zinc-300'
                                      }`}
                                    >
                                      {notif.badgeLabel}
                                    </span>
                                    <span className="text-[10px] text-zinc-500 font-mono-tabular">
                                      {new Date(
                                        notif.timestamp
                                      ).toLocaleString()}
                                    </span>
                                  </div>

                                  <div className="text-xs font-bold text-white">
                                    {notif.title}
                                  </div>
                                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                                    {notif.detail}
                                  </p>

                                  <div className="pt-0.5 flex flex-wrap items-center gap-3">
                                    {notif.orderId && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (
                                            !readNotificationIds.includes(
                                              notif.id
                                            )
                                          ) {
                                            const nextRead = [
                                              ...readNotificationIds,
                                              notif.id,
                                            ];
                                            setReadNotificationIds(nextRead);
                                            try {
                                              localStorage.setItem(
                                                'samo_admin_read_notifs_v1',
                                                JSON.stringify(nextRead)
                                              );
                                            } catch {}
                                          }
                                          setIsNotificationCenterOpen(false);
                                          handleSelectNav('orders');
                                        }}
                                        className="text-[11px] font-bold text-white hover:underline cursor-pointer"
                                      >
                                        View Order in Queue →
                                      </button>
                                    )}
                                    {notif.productId && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setIsNotificationCenterOpen(false);
                                          handleSelectNav('items');
                                          setProductStockFilter('out-of-stock');
                                        }}
                                        className="text-[11px] font-bold text-amber-300 hover:underline cursor-pointer"
                                      >
                                        View Out-of-Stock Product →
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                        )}
                      </div>

                      {/* Clean Footer (Removed Technical Text) */}
                      <div className="p-3 bg-zinc-900/90 border-t border-zinc-800 flex items-center justify-end rounded-b-2xl">
                        <button
                          type="button"
                          onClick={() => {
                            setIsNotificationCenterOpen(false);
                            handleSelectNav('orders');
                          }}
                          className="w-full sm:w-auto px-3.5 py-1.5 rounded-lg bg-white text-zinc-950 text-[11px] font-bold uppercase tracking-wider hover:bg-zinc-200 cursor-pointer shrink-0 text-center"
                        >
                          Open Orders Tab
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="hidden md:flex items-center gap-2.5 pl-2 border-l border-zinc-800">
                <div className="w-7 h-7 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-[11px] font-bold text-white uppercase">
                  {(currentUser?.email || 'A')[0]}
                </div>
                <div className="text-xs leading-tight">
                  <div className="font-semibold text-white">Admin (Main)</div>
                  <div className="text-[10px] text-zinc-400 truncate max-w-[140px]">
                    {currentUser?.email || 'Authorized Admin'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onSignOut}
                data-testid="admin-header-logout-btn"
                title="Log Out of Admin Dashboard"
                className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-red-950/80 text-zinc-200 hover:text-red-200 border border-zinc-800 hover:border-red-800/70 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out</span>
              </button>
            </div>
          </div>
        </header>

        {/* WORKSPACE BODY */}
        <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
          {(itemFeedback || catFeedback || bannerFeedback) && (
            <div className="p-3.5 rounded-xl bg-white text-zinc-950 text-xs font-bold uppercase tracking-wider flex items-center justify-between gap-3 shadow-md">
              <span>{itemFeedback || catFeedback || bannerFeedback}</span>
              <button
                type="button"
                onClick={() => {
                  setItemFeedback('');
                  setCatFeedback('');
                  setBannerFeedback('');
                }}
                className="text-zinc-600 hover:text-zinc-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* =====================================================================
              DEDICATED PAGE: STORE QUICK TOGGLES & CONTROLS (activeTab === 'toggles')
             ===================================================================== */}
          {activeTab === 'toggles' && (
            <div
              data-testid="admin-unified-quick-toggles"
              className="space-y-6"
            >
              <div className="bg-[#18181C] border border-zinc-800/90 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-700 flex items-center justify-center text-white shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h1 className="font-display text-lg sm:text-xl font-bold text-white uppercase tracking-wider">
                      Store Quick Toggles &amp; Controls
                    </h1>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      All 7 live website, shipping &amp; checkout switches in one dedicated page — synced across Cloudflare &amp; all devices
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {/* 1. Auto-Shrink Product Uploads (60%–70% Smaller) */}
                <div className="bg-[#18181C] border border-zinc-800/90 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-bold text-white">
                        Auto-Shrink Product Uploads
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                          shrinkUploadsEnabled
                            ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-700/70'
                            : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                        }`}
                      >
                        {shrinkUploadsEnabled ? 'ON · 60%–70%' : 'OFF'}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
                      {shrinkUploadsEnabled
                        ? 'Shrinking uploads by 60%–70% (e.g. 2 MB → 500–800 KB).'
                        : 'Uploading original full-resolution files.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={shrinkUploadsEnabled}
                    data-testid="toggle-shrink-uploads"
                    aria-label="Toggle Auto-Shrink Image Uploads On or Off"
                    onClick={() => {
                      const next = !shrinkUploadsEnabled;
                      handleToggleShrinkUploads();
                      recordAdminActivity(
                        'Auto-Shrink Uploads Toggled',
                        `Auto-Shrink Product Uploads turned ${next ? 'ON' : 'OFF'}`
                      );
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 items-center ${
                      shrinkUploadsEnabled
                        ? 'bg-white border-white'
                        : 'bg-zinc-800 border-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-200 ${
                        shrinkUploadsEnabled
                          ? 'translate-x-5 bg-zinc-950'
                          : 'translate-x-1 bg-zinc-400'
                      }`}
                    />
                  </button>
                </div>

                {/* 2. "1 Left / 2 Left" Low-Stock Urgency Label */}
                <div className="bg-[#18181C] border border-zinc-800/90 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-bold text-white">
                        &ldquo;1 Left / 2 Left&rdquo; Low-Stock Label
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                          showLowStockCount
                            ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-700/70'
                            : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                        }`}
                      >
                        {showLowStockCount ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
                      {showLowStockCount
                        ? 'Showing "1 LEFT" / "2 LEFT" inside selected size box.'
                        : 'Low-stock count hidden on product pop-ups.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={showLowStockCount}
                    data-testid="toggle-show-low-stock"
                    aria-label="Toggle 1 left and 2 left indicator on product pop-up"
                    onClick={() => {
                      const next = !showLowStockCount;
                      if (onToggleShowLowStockCount) {
                        onToggleShowLowStockCount(next);
                      }
                      recordAdminActivity(
                        'Low-Stock Label Toggled',
                        `"1 Left / 2 Left" label turned ${next ? 'ON' : 'OFF'}`
                      );
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 items-center ${
                      showLowStockCount
                        ? 'bg-white border-white'
                        : 'bg-zinc-800 border-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-200 ${
                        showLowStockCount
                          ? 'translate-x-5 bg-zinc-950'
                          : 'translate-x-1 bg-zinc-400'
                      }`}
                    />
                  </button>
                </div>

                {/* 3. COD Payment (Cash on Delivery) */}
                <div className="bg-[#18181C] border border-zinc-800/90 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-bold text-white">
                        COD Payment (Cash on Delivery)
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                          codEnabled
                            ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-700/70'
                            : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                        }`}
                      >
                        {codEnabled ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
                      {codEnabled
                        ? 'COD enabled alongside Whish/OMT in checkout.'
                        : 'Standard Delivery uses Whish/OMT Payment only.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={codEnabled}
                    data-testid="dashboard-toggle-cod-payment"
                    aria-label="Toggle COD Payment On or Off"
                    onClick={() => {
                      const next = !codEnabled;
                      if (onToggleCodEnabled) {
                        onToggleCodEnabled(next);
                      }
                      recordAdminActivity(
                        'Checkout Payment Updated',
                        `COD (Cash on Delivery) turned ${next ? 'ON' : 'OFF'}`
                      );
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 items-center ${
                      codEnabled
                        ? 'bg-white border-white'
                        : 'bg-zinc-800 border-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-200 ${
                        codEnabled
                          ? 'translate-x-5 bg-zinc-950'
                          : 'translate-x-1 bg-zinc-400'
                      }`}
                    />
                  </button>
                </div>

                {/* 4. Auto-Accept Incoming Orders */}
                <div className="bg-[#18181C] border border-zinc-800/90 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-bold text-white">
                        Auto-Accept Incoming Orders
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                          autoAcceptOrders
                            ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-700/70'
                            : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                        }`}
                      >
                        {autoAcceptOrders ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
                      Automatically approve incoming orders &amp; deduct stock.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoAcceptOrders}
                    data-testid="dashboard-toggle-auto-accept-orders"
                    aria-label="Toggle Auto-Accept Orders On or Off"
                    onClick={() => {
                      const next = !autoAcceptOrders;
                      onToggleAutoAcceptOrders(next);
                      recordAdminActivity(
                        'Auto-Accept Orders Toggled',
                        `Auto-Accept Orders turned ${next ? 'ON' : 'OFF'}`
                      );
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 items-center ${
                      autoAcceptOrders
                        ? 'bg-white border-white'
                        : 'bg-zinc-800 border-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-200 ${
                        autoAcceptOrders
                          ? 'translate-x-5 bg-zinc-950'
                          : 'translate-x-1 bg-zinc-400'
                      }`}
                    />
                  </button>
                </div>

                {/* 5. Newsletter Welcome Pop-Up */}
                <div className="bg-[#18181C] border border-zinc-800/90 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-bold text-white">
                        Newsletter Welcome Pop-Up
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                          newsletterPopupConfig.enabled
                            ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-700/70'
                            : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                        }`}
                      >
                        {newsletterPopupConfig.enabled ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
                      {newsletterPopupConfig.enabled
                        ? `Active · Pops after ${newsletterPopupConfig.delaySeconds}s (${newsletterPopupConfig.maxTimesPerDay}x/day).`
                        : 'Hidden on Homepage.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={newsletterPopupConfig.enabled}
                    data-testid="dashboard-toggle-newsletter-popup"
                    aria-label="Toggle Homepage Newsletter Pop-Up On or Off"
                    onClick={async () => {
                      const nextEnabled = !newsletterPopupConfig.enabled;
                      await commitNewsletterPopupDraft({
                        enabled: nextEnabled,
                      });
                      recordAdminActivity(
                        'Newsletter Pop-Up Toggled',
                        `Newsletter Welcome Pop-Up turned ${nextEnabled ? 'ON' : 'OFF'}`
                      );
                      setItemFeedback(
                        nextEnabled
                          ? '✓ Homepage Newsletter Pop-Up turned ON'
                          : 'Homepage Newsletter Pop-Up turned OFF'
                      );
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 items-center ${
                      newsletterPopupConfig.enabled
                        ? 'bg-white border-white'
                        : 'bg-zinc-800 border-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-200 ${
                        newsletterPopupConfig.enabled
                          ? 'translate-x-5 bg-zinc-950'
                          : 'translate-x-1 bg-zinc-400'
                      }`}
                    />
                  </button>
                </div>

                {/* 6. Product Size Guides (Master Switch) */}
                <div className="bg-[#18181C] border border-zinc-800/90 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-bold text-white">
                        Product Size Guides
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                          currentSizeConfig.masterEnabled
                            ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-700/70'
                            : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                        }`}
                      >
                        {currentSizeConfig.masterEnabled ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
                      {currentSizeConfig.masterEnabled
                        ? 'Size Guide drawers visible on product pop-ups & FAQ.'
                        : 'All Size Guides hidden across live website.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={currentSizeConfig.masterEnabled}
                    data-testid="dashboard-toggle-size-guides"
                    aria-label="Toggle Product Size Guides Master Switch On or Off"
                    onClick={() => {
                      const next = !currentSizeConfig.masterEnabled;
                      handleToggleMasterSizeGuide();
                      recordAdminActivity(
                        'Size Guides Toggled',
                        `Product Size Guides turned ${next ? 'ON' : 'OFF'}`
                      );
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 items-center ${
                      currentSizeConfig.masterEnabled
                        ? 'bg-white border-white'
                        : 'bg-zinc-800 border-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-200 ${
                        currentSizeConfig.masterEnabled
                          ? 'translate-x-5 bg-zinc-950'
                          : 'translate-x-1 bg-zinc-400'
                      }`}
                    />
                  </button>
                </div>

                {/* 7. Standard Delivery Shipping Fee & Free-Shipping Threshold (ON/OFF Toggle + Custom Rates) */}
                <div className="bg-[#18181C] border border-zinc-800/90 rounded-2xl p-4 sm:p-5 md:col-span-2 xl:col-span-3 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs sm:text-sm font-bold text-white">
                          Standard Delivery Shipping Fee &amp; Free Threshold
                        </span>
                         <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                            siteBanners.shippingFeeEnabled !== false
                              ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-700/70'
                              : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                          }`}
                        >
                          {siteBanners.shippingFeeEnabled !== false
                            ? `ON · $${siteBanners.standardDeliveryFee ?? 6} / FREE OVER $${siteBanners.freeShippingThreshold ?? 100}`
                            : 'OFF · FREE SHIPPING ON ALL ORDERS'}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
                        {siteBanners.shippingFeeEnabled !== false
                          ? `Charging $${siteBanners.standardDeliveryFee ?? 6} USD for Standard Delivery, and $0 (Complimentary Free) for orders $${siteBanners.freeShippingThreshold ?? 100} USD and above.`
                          : 'Shipping fee is turned OFF — all Standard Delivery orders receive complimentary $0 free delivery.'}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={siteBanners.shippingFeeEnabled !== false}
                      data-testid="dashboard-toggle-shipping-fee"
                      aria-label="Toggle Standard Delivery Shipping Fee On or Off"
                      onClick={async () => {
                        const currentEnabled =
                          siteBanners.shippingFeeEnabled !== false;
                        const nextEnabled = !currentEnabled;
                        await onUpdateSiteBanners({
                          ...siteBanners,
                          shippingFeeEnabled: nextEnabled,
                        });
                        recordAdminActivity(
                          'Shipping Fee Toggled',
                          `Standard Delivery Shipping Fee turned ${
                            nextEnabled ? 'ON' : 'OFF (Free Shipping on All Orders)'
                          }`
                        );
                        setShippingSaveFeedback(
                          nextEnabled
                            ? `✓ Shipping fee turned ON ($${siteBanners.standardDeliveryFee ?? 6} / Free over $${siteBanners.freeShippingThreshold ?? 100})`
                            : '✓ Shipping fee turned OFF (Free Shipping on all orders)'
                        );
                        setTimeout(() => setShippingSaveFeedback(''), 3500);
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 items-center ${
                        siteBanners.shippingFeeEnabled !== false
                          ? 'bg-white border-white'
                          : 'bg-zinc-800 border-zinc-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-200 ${
                          siteBanners.shippingFeeEnabled !== false
                            ? 'translate-x-5 bg-zinc-950'
                            : 'translate-x-1 bg-zinc-400'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="pt-3 border-t border-zinc-800/80 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                          Shipping Fee ($ USD)
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-zinc-400">
                            $
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={shippingFeeDraft}
                            onChange={(e) => setShippingFeeDraft(e.target.value)}
                            placeholder="6"
                            className="w-full pl-7 pr-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs sm:text-sm font-semibold text-white focus:outline-none focus:border-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                          Free Shipping After ($ USD)
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-zinc-400">
                            $
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={freeThresholdDraft}
                            onChange={(e) =>
                              setFreeThresholdDraft(e.target.value)
                            }
                            placeholder="100"
                            className="w-full pl-7 pr-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs sm:text-sm font-semibold text-white focus:outline-none focus:border-white"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Editable Checkout Delivery Text Box */}
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                          Checkout Delivery Text (Shown on Checkout Delivery Option)
                        </label>
                        <button
                          type="button"
                          onClick={() => setCheckoutDeliveryLabelDraft('')}
                          className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 hover:text-white underline cursor-pointer"
                        >
                          Reset to Auto Text
                        </button>
                      </div>
                      <input
                        type="text"
                        value={checkoutDeliveryLabelDraft}
                        onChange={(e) =>
                          setCheckoutDeliveryLabelDraft(e.target.value)
                        }
                        placeholder={`Standard Delivery (Complimentary over $${
                          Number(freeThresholdDraft) >= 0
                            ? Number(freeThresholdDraft) || 0
                            : 100
                        }, otherwise $${
                          Number(shippingFeeDraft) >= 0
                            ? Number(shippingFeeDraft) || 0
                            : 6
                        })`}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white"
                      />
                      <div className="text-[10px] text-zinc-400 flex flex-wrap items-center gap-1.5">
                        <span className="uppercase tracking-wider font-semibold text-zinc-500">
                          Live Checkout Preview:
                        </span>
                        <span className="text-zinc-200 font-medium">
                          {siteBanners.shippingFeeEnabled === false ||
                          (Number(shippingFeeDraft) || 0) <= 0
                            ? 'Standard Delivery (Complimentary Free Delivery)'
                            : checkoutDeliveryLabelDraft.trim()
                            ? checkoutDeliveryLabelDraft.trim()
                            : (Number(freeThresholdDraft) || 0) > 0
                            ? `Standard Delivery (Complimentary over $${
                                Number(freeThresholdDraft) || 0
                              }, otherwise $${Number(shippingFeeDraft) || 0})`
                            : `Standard Delivery ($${
                                Number(shippingFeeDraft) || 0
                              } flat rate)`}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          const parsedFee = Math.max(
                            0,
                            Math.round((Number(shippingFeeDraft) || 0) * 100) /
                              100
                          );
                          const parsedThreshold = Math.max(
                            0,
                            Math.round(
                              (Number(freeThresholdDraft) || 0) * 100
                            ) / 100
                          );
                          const cleanedLabel = checkoutDeliveryLabelDraft.trim();
                          setShippingFeeDraft(String(parsedFee));
                          setFreeThresholdDraft(String(parsedThreshold));
                          setCheckoutDeliveryLabelDraft(cleanedLabel);
                          await onUpdateSiteBanners({
                            ...siteBanners,
                            shippingFeeEnabled:
                              siteBanners.shippingFeeEnabled !== false,
                            standardDeliveryFee: parsedFee,
                            freeShippingThreshold: parsedThreshold,
                            standardDeliveryCheckoutLabel: cleanedLabel,
                          });
                          recordAdminActivity(
                            'Shipping Rates Updated',
                            `Standard Delivery set to $${parsedFee} USD (Free over $${parsedThreshold} USD)${
                              cleanedLabel ? ` · Text: "${cleanedLabel}"` : ''
                            }`
                          );
                          setShippingSaveFeedback(
                            `✓ Saved: $${parsedFee} shipping · Free over $${parsedThreshold}${
                              cleanedLabel ? ` · Custom checkout text updated` : ''
                            }`
                          );
                          setTimeout(() => setShippingSaveFeedback(''), 3500);
                        }}
                        className="w-full sm:w-auto py-2.5 px-5 rounded-xl bg-white text-zinc-950 text-xs font-bold uppercase tracking-wider hover:bg-zinc-200 transition-colors cursor-pointer"
                      >
                        Save Shipping Rates
                      </button>
                    </div>
                  </div>

                  {shippingSaveFeedback && (
                    <div className="text-[11px] font-semibold text-emerald-400">
                      {shippingSaveFeedback}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* =====================================================================
              SECTION 1 & 2: DASHBOARD OVERVIEW & ITEMS / PRODUCTS CATALOG
              (Matches Reference Image: Welcome Back, Admin! + Add Product / Add Category
               + Quick Categories + Products List with In-Stock Toggle, Edit, Delete)
             ===================================================================== */}
          {(activeTab === 'dashboard' || activeTab === 'items') && (
            <div className="space-y-6">
              {/* Top Greeting & Primary Action Buttons */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
                    {activeTab === 'dashboard'
                      ? 'Welcome Back, Admin!'
                      : `Items & Products (${products.length})`}
                  </h1>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Toggle any item switch off to mark it Out of Stock on the
                    storefront, click the pencil to edit name/sizes/colors/photos,
                    or add new products.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsAddProductModalOpen(true)}
                    className="px-4 py-2.5 rounded-xl bg-white text-zinc-950 text-xs font-bold tracking-wider uppercase hover:bg-zinc-200 transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Product</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsAddCategoryModalOpen(true)}
                    className="px-4 py-2.5 rounded-xl bg-[#18181C] text-white border border-zinc-700 text-xs font-bold tracking-wider uppercase hover:bg-zinc-800 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Category</span>
                  </button>
                </div>
              </div>

              {/* Quick Categories Section (Collapsible on Dashboard — Hidden by Default on Entry) */}
              <div className="bg-[#18181C]/60 border border-zinc-800/90 rounded-2xl p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setIsQuickCategoriesOpen((prev) => !prev)
                    }
                    aria-expanded={
                      activeTab === 'items' ? true : isQuickCategoriesOpen
                    }
                    data-testid="toggle-quick-categories-section"
                    className="flex items-center gap-2 text-left group cursor-pointer"
                  >
                    <span className="w-6 h-6 rounded-lg bg-zinc-900 border border-zinc-800 group-hover:border-zinc-700 flex items-center justify-center text-zinc-300 group-hover:text-white transition-colors">
                      {(activeTab === 'items' || isQuickCategoriesOpen) ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <h2 className="text-xs sm:text-sm font-bold text-white">
                      Quick Categories
                    </h2>
                    <span className="px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-[11px] font-mono-tabular text-zinc-400">
                      ({quickCategoriesWithCounts.length})
                    </span>
                    <span className="text-[11px] text-zinc-500 hidden md:inline">
                      {(activeTab === 'items' || isQuickCategoriesOpen)
                        ? 'Click arrow to hide'
                        : 'Click arrow to unhide'}
                    </span>
                  </button>

                  {(activeTab === 'items' || isQuickCategoriesOpen) && (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      {(
                        [
                          { id: 'all', label: 'All Depts' },
                          { id: 'women', label: 'Women' },
                          { id: 'kids', label: 'Kids' },
                        ] as const
                      ).map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            setSelectedDeptFilter(d.id);
                            setSelectedQuickCategory('all');
                          }}
                          className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                            selectedDeptFilter === d.id
                              ? 'bg-white text-zinc-950'
                              : 'bg-[#18181C] text-zinc-400 hover:text-white border border-zinc-800'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {(activeTab === 'items' || isQuickCategoriesOpen) && (
                  <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pt-1 pb-1">
                    <button
                      type="button"
                      onClick={() => setSelectedQuickCategory('all')}
                      className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        selectedQuickCategory === 'all'
                          ? 'bg-white text-zinc-950 border-white'
                          : 'bg-[#18181C] text-zinc-200 border-zinc-800 hover:border-zinc-700'
                      }`}
                    >
                      <Package className="w-3.5 h-3.5" />
                      <span>All Categories</span>
                      <span
                        className={`text-[11px] font-mono-tabular ${
                          selectedQuickCategory === 'all'
                            ? 'text-zinc-700'
                            : 'text-zinc-500'
                        }`}
                      >
                        ({products.length})
                      </span>
                    </button>

                    {quickCategoriesWithCounts
                      .filter(
                        (c) =>
                          selectedDeptFilter === 'all' ||
                          c.department === selectedDeptFilter
                      )
                      .map((cat) => {
                        const catFilterKey = `${cat.department}::${cat.name}`;
                        const isSelected =
                          selectedQuickCategory === catFilterKey;
                        return (
                          <div
                            key={cat.id}
                            className={`rounded-xl border text-xs font-semibold flex items-center whitespace-nowrap shrink-0 transition-all ${
                              isSelected
                                ? 'bg-white text-zinc-950 border-white'
                                : 'bg-[#18181C] text-zinc-200 border-zinc-800 hover:border-zinc-700'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedQuickCategory(
                                  isSelected ? 'all' : catFilterKey
                                )
                              }
                              className="pl-3.5 pr-2 py-2.5 flex items-center gap-2 cursor-pointer"
                            >
                              <span>
                                {cat.department === 'kids'
                                  ? `Kids · ${cat.name}`
                                  : cat.name}
                              </span>
                              <span
                                className={`text-[11px] font-mono-tabular ${
                                  isSelected
                                    ? 'text-zinc-700'
                                    : 'text-zinc-500'
                                }`}
                              >
                                ({cat.count})
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingCategory(cat);
                                setEditCatName(cat.name);
                                setEditCatDesc(cat.description || '');
                                setEditCatSizeGuides(
                                  cat.sizeGuides ||
                                    inferDefaultSizeGuidesForCategory(cat.name)
                                );
                                setEditCatOrderInput(
                                  typeof cat.sortOrder === 'number'
                                    ? String(cat.sortOrder)
                                    : ''
                                );
                              }}
                              aria-label={`Edit category name ${cat.name}`}
                              title={`Rename "${cat.name}" category`}
                              className={`pr-2.5 pl-1 py-2.5 cursor-pointer transition-colors ${
                                isSelected
                                  ? 'text-zinc-600 hover:text-zinc-950'
                                  : 'text-zinc-500 hover:text-white'
                              }`}
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}

                    <button
                      type="button"
                      onClick={() => setIsAddCategoryModalOpen(true)}
                      aria-label="Quick add category"
                      title="Add New Category"
                      className="w-9 h-9 rounded-full bg-[#18181C] border border-zinc-800 hover:border-zinc-600 text-zinc-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Products List Card (Collapsible on Dashboard — Hidden by Default on Entry) */}
              <div className="bg-[#18181C]/60 border border-zinc-800/90 rounded-2xl p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setIsQuickProductsOpen((prev) => !prev)}
                    aria-expanded={
                      activeTab === 'items' ? true : isQuickProductsOpen
                    }
                    data-testid="toggle-quick-products-section"
                    className="flex items-center gap-2 text-left group cursor-pointer"
                  >
                    <span className="w-6 h-6 rounded-lg bg-zinc-900 border border-zinc-800 group-hover:border-zinc-700 flex items-center justify-center text-zinc-300 group-hover:text-white transition-colors">
                      {(activeTab === 'items' || isQuickProductsOpen) ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <h2 className="text-xs sm:text-sm font-bold text-white">
                      Products List
                    </h2>
                    <span className="px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-[11px] font-mono-tabular text-zinc-400">
                      ({products.length})
                    </span>
                    {outOfStockCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-950/70 border border-amber-800/70 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        {outOfStockCount} Out of Stock
                      </span>
                    )}
                    <span className="text-[11px] text-zinc-500 hidden md:inline">
                      {(activeTab === 'items' || isQuickProductsOpen)
                        ? 'Click arrow to hide'
                        : 'Click arrow to unhide'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectNav('banners')}
                    className="text-[11px] font-semibold text-zinc-300 hover:text-white underline cursor-pointer flex items-center gap-1"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>Manage Homepage &amp; Category Banners →</span>
                  </button>
                </div>

                {(activeTab === 'items' || isQuickProductsOpen) && (
                  <div className="space-y-3 pt-1">
                    {/* All Products | Out of Stock Tabs */}
                    <div className="flex items-center gap-6 border-b border-zinc-800">
                      <button
                        type="button"
                        onClick={() => setProductStockFilter('all')}
                        className={`pb-2.5 text-xs font-semibold transition-colors cursor-pointer border-b-2 ${
                          productStockFilter === 'all'
                            ? 'text-white border-white'
                            : 'text-zinc-400 hover:text-zinc-200 border-transparent'
                        }`}
                      >
                        All Products ({products.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setProductStockFilter('out-of-stock')}
                        className={`pb-2.5 text-xs font-semibold transition-colors cursor-pointer border-b-2 ${
                          productStockFilter === 'out-of-stock'
                            ? 'text-white border-white'
                            : 'text-zinc-400 hover:text-zinc-200 border-transparent'
                        }`}
                      >
                        Out of Stock ({outOfStockCount})
                      </button>
                    </div>

                    {/* Products Rows Container */}
                    <div className="bg-[#18181C] border border-zinc-800/90 rounded-2xl divide-y divide-zinc-800/80 overflow-hidden">
                      {displayedAdminProducts.length === 0 ? (
                        <div className="p-10 text-center space-y-3">
                          <p className="text-xs text-zinc-400">
                            {productStockFilter === 'out-of-stock'
                              ? 'No products are currently marked Out of Stock.'
                              : 'No products match the selected filter.'}
                          </p>
                          {selectedQuickCategory !== 'all' && (
                            <button
                              type="button"
                              onClick={() => setSelectedQuickCategory('all')}
                              className="px-3.5 py-1.5 rounded-lg bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                            >
                              Show All Categories
                            </button>
                          )}
                        </div>
                      ) : (
                        displayedAdminProducts.map((prod) =>
                          renderProductRow(prod)
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Dashboard Pending Orders & Quick Site Banners Section (Full-Width Balanced Desktop Layout) */}
              {activeTab === 'dashboard' && (
                <div className="space-y-4">
                  {/* Pending Orders Queue Card (Collapsible — Hidden by Default on Entry) */}
                  <div className="bg-[#18181C]/60 border border-zinc-800/90 rounded-2xl p-3.5 sm:p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setIsPendingOrdersOpen((prev) => !prev)
                        }
                        aria-expanded={isPendingOrdersOpen}
                        data-testid="toggle-pending-orders-section"
                        className="flex items-center gap-2 text-left group cursor-pointer"
                      >
                        <span className="w-6 h-6 rounded-lg bg-zinc-900 border border-zinc-800 group-hover:border-zinc-700 flex items-center justify-center text-zinc-300 group-hover:text-white transition-colors">
                          {isPendingOrdersOpen ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </span>
                        <h2 className="text-xs sm:text-sm font-bold text-white">
                          Pending Orders
                        </h2>
                        <span className="px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-[11px] font-mono-tabular text-zinc-300">
                          ({pendingOrders.length})
                        </span>
                        <span className="text-[11px] text-zinc-500 hidden md:inline">
                          {isPendingOrdersOpen
                            ? 'Click arrow to hide'
                            : 'Click arrow to unhide'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSelectNav('orders')}
                        className="text-xs font-semibold text-zinc-300 hover:text-white underline cursor-pointer"
                      >
                        View All Orders ({orders.length}) →
                      </button>
                    </div>

                    {isPendingOrdersOpen && (
                      <div className="bg-[#18181C] border border-zinc-800/90 rounded-2xl divide-y divide-zinc-800/80 overflow-hidden">
                        {orders.length === 0 ? (
                          <div className="p-8 text-center text-xs text-zinc-400">
                            No orders received yet.
                          </div>
                        ) : (
                          orders.slice(0, 6).map((ord) => {
                            const ordStockAlerts = getOrderStockAlerts(ord);
                            const isWhishOrOmt =
                              ord.paymentMethod === 'Whish/OMT Payment' ||
                              ord.paymentMethod === 'Whish' ||
                              ord.paymentMethod === 'OMT' ||
                              String(ord.paymentMethod || '')
                                .toLowerCase()
                                .includes('whish') ||
                              String(ord.paymentMethod || '')
                                .toLowerCase()
                                .includes('omt');

                            return (
                              <div
                                key={ord.id}
                                className="p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4 hover:bg-zinc-900/40 transition-colors"
                              >
                                {/* Left Column: Customer Info, Summary & Stock Alerts */}
                                <div className="min-w-0 flex-1 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs sm:text-sm font-bold text-white truncate">
                                      {ord.customerName}
                                    </span>
                                    <span className="text-[11px] font-mono-tabular text-zinc-400">
                                      {ord.orderNumber}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded text-[9.5px] font-bold uppercase tracking-wider border ${
                                        ord.status === 'accepted'
                                          ? 'bg-emerald-950/70 border-emerald-700/70 text-emerald-300'
                                          : ord.status === 'rejected'
                                          ? 'bg-red-950/70 border-red-700/70 text-red-300'
                                          : 'bg-amber-950/70 border-amber-700/70 text-amber-300'
                                      }`}
                                    >
                                      {ord.status}
                                    </span>
                                    {ord.paymentMethod && (
                                      <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700/80 text-zinc-300 text-[9.5px] font-bold uppercase tracking-wider">
                                        {ord.paymentMethod}
                                      </span>
                                    )}
                                  </div>

                                  <p className="text-xs text-zinc-400 leading-relaxed break-words">
                                    {ord.itemsSummary}
                                  </p>

                                  {ordStockAlerts.length > 0 && (
                                    <div className="space-y-1 pt-1">
                                      {ordStockAlerts.map((alert) => (
                                        <div
                                          key={alert.id}
                                          data-testid="admin-order-stock-alert"
                                          className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-bold tracking-wide flex items-start gap-1.5 ${
                                            alert.type === 'product'
                                              ? 'bg-red-950/85 border-red-700/80 text-red-200'
                                              : 'bg-amber-950/85 border-amber-700/80 text-amber-200'
                                          }`}
                                        >
                                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                          <span>{alert.message}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                {/* Right Dedicated Action Rail: Whish/OMT Badge + Total Price + Approve/Reject */}
                                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between xl:justify-end gap-3 pt-2.5 xl:pt-0 border-t xl:border-t-0 border-zinc-800/70 shrink-0">
                                  {isWhishOrOmt &&
                                    (!ord.paymentVerified ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onConfirmOrderPayment
                                            ? onConfirmOrderPayment(ord.id)
                                            : onUpdateOrderStatus(
                                                ord.id,
                                                'accepted'
                                              )
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-emerald-950/90 border border-emerald-500/80 text-emerald-300 hover:bg-emerald-600 hover:text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap"
                                      >
                                        Payment Received? Yes — Send Email
                                      </button>
                                    ) : (
                                      <span className="px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-700/70 text-emerald-300 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">
                                        ✓ Payment Received · Email Sent
                                      </span>
                                    ))}

                                  <div className="font-mono-tabular text-xs sm:text-sm font-bold text-white min-w-[72px] text-left sm:text-right">
                                    ${ord.totalPrice.toLocaleString()}
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateOrderStatus(ord.id, 'accepted')
                                      }
                                      className="px-3 py-1.5 rounded-lg bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-700/70 text-emerald-300 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                                    >
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateOrderStatus(ord.id, 'rejected')
                                      }
                                      className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-red-950/80 border border-zinc-700 hover:border-red-800/70 text-zinc-300 hover:text-red-200 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>

                  {/* Quick Shortcut Card to Site & Category Banners */}
                  <div className="bg-[#18181C] border border-zinc-800/90 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1 max-w-2xl">
                      <div className="flex items-center gap-2 text-white font-bold text-xs uppercase tracking-wider">
                        <Film className="w-4 h-4" />
                        <span>Site &amp; Category Banners</span>
                      </div>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        Change the Homepage Hero Video/Image, Middle Campaign
                        Banner, 3 Bottom Section Banners, Showroom Banner, or
                        the in-feed banners inside every product category.
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSelectNav('banners')}
                        className="py-2.5 px-4 rounded-xl bg-white text-zinc-950 text-xs font-bold uppercase tracking-wider hover:bg-zinc-200 transition-colors cursor-pointer flex items-center justify-between gap-2"
                      >
                        <span>Edit Homepage &amp; Showroom Banners</span>
                        <ChevronRight className="w-4 h-4 shrink-0" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectNav('categories')}
                        className="py-2.5 px-4 rounded-xl bg-zinc-900 text-zinc-200 border border-zinc-700 text-xs font-bold uppercase tracking-wider hover:bg-zinc-800 transition-colors cursor-pointer flex items-center justify-between gap-2"
                      >
                        <span>Edit Category Mid-Page Banners</span>
                        <ChevronRight className="w-4 h-4 shrink-0" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =====================================================================
              SECTION 3: SITE BANNERS & VIDEO MANAGER
              (Clearly marked slots for Homepage Video, Homepage Middle Banner,
               3 Homepage Bottom Banners, and Showroom Page Hero Banner)
             ===================================================================== */}
          {activeTab === 'runway' && (
            <React.Suspense
              fallback={
                <div className="p-8 rounded-2xl bg-[#18181C] border border-zinc-800 text-xs font-mono-tabular uppercase tracking-widest text-zinc-400">
                  Loading Runway Manager...
                </div>
              }
            >
              <AdminRunwaySection
                config={localSiteBanners.runwayConfig || DEFAULT_RUNWAY_CONFIG}
                products={products}
                onSave={async (nextRunwayConfig) => {
                  const next: SiteBannersConfig = {
                    ...localSiteBanners,
                    runwayConfig: nextRunwayConfig,
                  };
                  setLocalSiteBanners(next);
                  await onUpdateSiteBanners(next);
                }}
                onResetDefaults={() => DEFAULT_RUNWAY_CONFIG}
                onUploadCutoutFile={uploadRunwayCutoutToR2}
                onUploadTurnaroundVideoFile={uploadVideoFileToR2}
                onDeleteMediaUrls={async (urls) => {
                  if (urls.length > 0) {
                    await deleteMediaFromR2(urls);
                  }
                }}
              />
            </React.Suspense>
          )}

          {activeTab === 'banners' && (
            <div className="space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white uppercase tracking-wider">
                    Site Banners &amp; Video Manager
                  </h1>
                  <p className="text-xs text-zinc-400 mt-1">
                    Every banner on the Homepage and Showroom page is clearly
                    numbered and marked below. Upload iPhone videos (.hevc, .mov, .mp4) or
                    photos with the automatic WebP shrinker (~35–60 KB) or paste a direct URL anytime.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 self-start">
                  <button
                    type="button"
                    onClick={async () => {
                      await onUpdateSiteBanners(localSiteBanners);
                      setBannerFeedback(
                        '✓ All Banners & Videos Published to Cloud Database & Live Website'
                      );
                    }}
                    className="px-4 py-2 rounded-xl bg-white text-zinc-950 text-xs font-bold uppercase tracking-wider hover:bg-zinc-200 transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save &amp; Publish All Banners</span>
                  </button>
                </div>
              </div>

              {!currentUser && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-300">
                  <div className="flex items-center gap-2">
                    <span className="font-bold">Cloud Sync Note:</span>
                    <span>To permanently save banner/video changes to the live website (samoweave.com), sign in with your authorized admin Google account.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onGoogleSignIn()}
                    className="px-3 py-1.5 rounded-lg bg-white text-zinc-950 font-bold hover:bg-zinc-200 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                  >
                    Sign In with Google
                  </button>
                </div>
              )}

              {/* BANNER #1: HOMEPAGE TOP HERO VIDEO / IMAGE BANNER */}
              <div className="bg-[#18181C] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
                  <div>
                    <span className="text-[10px] font-mono-tabular uppercase tracking-widest text-zinc-400 block">
                      BANNER SLOT #1 · HOMEPAGE TOP SECTION (UNDER NAVBAR)
                    </span>
                    <h2 className="text-base sm:text-lg font-bold text-white mt-0.5">
                      1. Homepage — Top Hero Video or Image Banner
                    </h2>
                  </div>

                  {/* Mode Switcher: Video vs Image */}
                  <div className="flex items-center gap-1.5 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
                    <button
                      type="button"
                      onClick={() =>
                        updateSiteBannerField(
                          'homeHeroMediaType',
                          'video',
                          'Homepage Hero Mode (Video)'
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                        localSiteBanners.homeHeroMediaType === 'video'
                          ? 'bg-white text-zinc-950'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Use Video
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSiteBannerField(
                          'homeHeroMediaType',
                          'image',
                          'Homepage Hero Mode (Image)'
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                        localSiteBanners.homeHeroMediaType === 'image'
                          ? 'bg-white text-zinc-950'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Use Photo Banner
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  {/* Live Preview */}
                  <div className="lg:col-span-5 aspect-video rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800 relative">
                    {localSiteBanners.homeHeroMediaType === 'video' ? (
                      <video
                        key={localSiteBanners.homeHeroVideoUrl}
                        src={localSiteBanners.homeHeroVideoUrl}
                        muted
                        loop
                        autoPlay
                        playsInline
                        onError={(e) => {
                          if (e.currentTarget.src.indexOf(DEFAULT_HERO_VIDEO_URL) === -1) {
                            e.currentTarget.src = DEFAULT_HERO_VIDEO_URL;
                          }
                        }}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ProductImage
                        src={localSiteBanners.homeHeroImageUrl}
                        alt="Homepage Top Hero Banner"
                        category="Jacket"
                        styleType="Fine Leather"
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute bottom-2 left-2 px-2.5 py-1 bg-black/75 text-white text-[10px] font-mono-tabular uppercase rounded">
                      Active Mode:{' '}
                      {localSiteBanners.homeHeroMediaType.toUpperCase()}
                    </div>
                  </div>

                  {/* Controls */}
                  <div className="lg:col-span-7 space-y-4">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300">
                          Hero Video URL (.mp4 or .webm — Primary / Mobile &amp; Default) — Active when &ldquo;Use
                          Video&rdquo; is selected
                        </label>
                        {Boolean(
                          localSiteBanners.homeHeroVideoUrl &&
                            localSiteBanners.homeHeroVideoUrl.trim()
                        ) && (
                          <button
                            type="button"
                            onClick={() =>
                              setVideoPendingDelete({
                                label: 'Homepage Hero Video',
                                description:
                                  'This will delete your Hero Video from storage and clear the video URL.',
                                onConfirm: () => {
                                  const oldUrl = (
                                    localSiteBanners.homeHeroVideoUrl || ''
                                  ).trim();
                                  const desktopUrl = (
                                    localSiteBanners.homeHeroDesktopVideoUrl || ''
                                  ).trim();
                                  const rawPhoto = (
                                    localSiteBanners.homeHeroImageUrl || ''
                                  ).trim();
                                  const hasRealPhoto = Boolean(
                                    rawPhoto && !rawPhoto.startsWith('studio://')
                                  );
                                  const next = {
                                    ...localSiteBanners,
                                    homeHeroMediaType: hasRealPhoto
                                      ? ('image' as const)
                                      : localSiteBanners.homeHeroMediaType,
                                    homeHeroVideoUrl: '',
                                  };
                                  setLocalSiteBanners(next);
                                  onUpdateSiteBanners(next);
                                  if (oldUrl && oldUrl !== desktopUrl) {
                                    deleteMediaFromR2(oldUrl).catch(() => {});
                                  }
                                  setBannerFeedback(
                                    '✓ Deleted Homepage Hero Video from R2'
                                  );
                                },
                              })
                            }
                            className="px-2.5 py-1 rounded-md bg-red-950/60 hover:bg-red-900/70 text-red-200 border border-red-800/70 text-[10px] font-bold uppercase tracking-wider cursor-pointer inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3 shrink-0" />
                            <span>Delete Video</span>
                          </button>
                        )}
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-2">
                        <input
                          type="text"
                          value={localSiteBanners.homeHeroVideoUrl}
                          onChange={(e) =>
                            updateSiteBannerField(
                              'homeHeroVideoUrl',
                              e.target.value
                            )
                          }
                          placeholder="https://... (.mp4 or .webm video URL)"
                          className="flex-1 px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                        />
                        <R2VideoUploadButton
                          ariaLabel="Upload Homepage Hero Video"
                          label={
                            localSiteBanners.homeHeroVideoUrl &&
                            localSiteBanners.homeHeroVideoUrl.trim()
                              ? 'Replace Video'
                              : 'Upload Video'
                          }
                          onUploaded={(url, posterUrl) => {
                            const oldUrl = localSiteBanners.homeHeroVideoUrl;
                            const oldPosterUrl =
                              localSiteBanners.homeHeroImageUrl;
                            const next = {
                              ...localSiteBanners,
                              homeHeroMediaType: 'video' as const,
                              homeHeroVideoUrl: url,
                              ...(posterUrl
                                ? { homeHeroImageUrl: posterUrl }
                                : {}),
                            };
                            setLocalSiteBanners(next);
                            onUpdateSiteBanners(next);
                            cleanupReplacedHeroVideo(oldUrl, [
                              url,
                              next.homeHeroDesktopVideoUrl,
                            ]);
                            if (
                              posterUrl &&
                              oldPosterUrl &&
                              oldPosterUrl.trim() &&
                              !oldPosterUrl.startsWith('studio://') &&
                              oldPosterUrl !== posterUrl &&
                              oldPosterUrl !== next.homeHeroDesktopImageUrl
                            ) {
                              deleteMediaFromR2(oldPosterUrl).catch(() => {});
                            }
                            setBannerFeedback(
                              posterUrl
                                ? '✓ Uploaded & Activated New Homepage Hero Video + Auto-Generated Instant Poster'
                                : '✓ Uploaded & Activated New Homepage Hero Video'
                            );
                          }}
                        />
                      </div>

                      {/* Optional Desktop Hero Video Override */}
                      <div className="mt-2.5 pt-2.5 border-t border-zinc-800/80 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                            Optional Desktop Hero Video Override (Displays on Desktop &ge; 1024px; falls back to Mobile video if empty)
                          </label>
                          {Boolean(
                            localSiteBanners.homeHeroDesktopVideoUrl &&
                              localSiteBanners.homeHeroDesktopVideoUrl.trim()
                          ) && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  const oldDesktopUrl =
                                    localSiteBanners.homeHeroDesktopVideoUrl;
                                  updateSiteBannerField(
                                    'homeHeroDesktopVideoUrl',
                                    '',
                                    'Hero Desktop Video Reset to Same as Mobile',
                                    true
                                  );
                                  cleanupReplacedHeroVideo(oldDesktopUrl, [
                                    localSiteBanners.homeHeroVideoUrl,
                                  ]);
                                }}
                                className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                              >
                                Reset Desktop to Same as Mobile
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setVideoPendingDelete({
                                    label: 'Desktop Homepage Hero Video Override',
                                    description:
                                      'This will delete the custom Desktop Hero Video from storage and fall back to the Primary / Mobile Hero Video on desktop.',
                                    onConfirm: () => {
                                      const oldDesktopUrl =
                                        localSiteBanners.homeHeroDesktopVideoUrl;
                                      updateSiteBannerField(
                                        'homeHeroDesktopVideoUrl',
                                        '',
                                        'Deleted Desktop Hero Video Override',
                                        true
                                      );
                                      cleanupReplacedHeroVideo(oldDesktopUrl, [
                                        localSiteBanners.homeHeroVideoUrl,
                                      ]);
                                    },
                                  })
                                }
                                className="px-2 py-0.5 rounded bg-red-950/60 hover:bg-red-900/70 text-red-200 border border-red-800/70 text-[10px] font-bold uppercase tracking-wider cursor-pointer inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3 shrink-0" />
                                <span>Delete Desktop Video</span>
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-2">
                          <input
                            type="text"
                            value={localSiteBanners.homeHeroDesktopVideoUrl || ''}
                            onChange={(e) =>
                              updateSiteBannerField(
                                'homeHeroDesktopVideoUrl',
                                e.target.value,
                                'Homepage Desktop Hero Video'
                              )
                            }
                            placeholder="Optional Desktop Video URL (leave empty to use Mobile/Primary video on both)"
                            className="flex-1 px-3 py-2 text-xs bg-zinc-900/80 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                          />
                          <R2VideoUploadButton
                            ariaLabel="Upload Homepage Desktop Hero Video"
                            label={
                              localSiteBanners.homeHeroDesktopVideoUrl &&
                              localSiteBanners.homeHeroDesktopVideoUrl.trim()
                                ? 'Replace Desktop Video'
                                : 'Upload Desktop Version (Optional)'
                            }
                            onUploaded={(url, posterUrl) => {
                              const oldDesktopUrl =
                                localSiteBanners.homeHeroDesktopVideoUrl;
                              const oldDesktopPosterUrl =
                                localSiteBanners.homeHeroDesktopImageUrl;
                              const next = {
                                ...localSiteBanners,
                                homeHeroMediaType: 'video' as const,
                                homeHeroDesktopVideoUrl: url,
                                ...(posterUrl
                                  ? { homeHeroDesktopImageUrl: posterUrl }
                                  : {}),
                              };
                              setLocalSiteBanners(next);
                              onUpdateSiteBanners(next);
                              cleanupReplacedHeroVideo(oldDesktopUrl, [
                                url,
                                next.homeHeroVideoUrl,
                              ]);
                              if (
                                posterUrl &&
                                oldDesktopPosterUrl &&
                                oldDesktopPosterUrl.trim() &&
                                !oldDesktopPosterUrl.startsWith('studio://') &&
                                oldDesktopPosterUrl !== posterUrl &&
                                oldDesktopPosterUrl !== next.homeHeroImageUrl
                              ) {
                                deleteMediaFromR2(oldDesktopPosterUrl).catch(
                                  () => {}
                                );
                              }
                              setBannerFeedback(
                                posterUrl
                                  ? '✓ Uploaded & Activated Desktop Homepage Hero Video + Auto-Generated Instant Poster'
                                  : '✓ Uploaded & Activated Desktop Homepage Hero Video'
                              );
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1.5">
                        Hero Photo Banner URL (Primary / Mobile &amp; Default) — Active when
                        &ldquo;Use Photo Banner&rdquo; is selected
                      </label>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-2">
                        <input
                          type="text"
                          value={localSiteBanners.homeHeroImageUrl}
                          onChange={(e) =>
                            updateSiteBannerField(
                              'homeHeroImageUrl',
                              e.target.value
                            )
                          }
                          placeholder="https://... (Hero Image URL)"
                          className="flex-1 px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                        />
                        <R2ImageUploadButton
                          ariaLabel="Upload Homepage Hero Image Banner"
                          label="Upload & Shrink Banner"
                          previousUrlToCleanup={localSiteBanners.homeHeroImageUrl}
                          onUploaded={(url) => {
                            const next = {
                              ...localSiteBanners,
                              homeHeroMediaType: 'image' as const,
                              homeHeroImageUrl: url,
                            };
                            setLocalSiteBanners(next);
                            onUpdateSiteBanners(next);
                            setBannerFeedback(
                              '✓ Uploaded & Activated Homepage Hero Image Banner'
                            );
                          }}
                        />
                      </div>

                      {/* Optional Desktop Hero Photo Override */}
                      <div className="mt-2.5 pt-2.5 border-t border-zinc-800/80 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                            Optional Desktop Hero Photo Override (2560&times;1600 Wide Desktop Crop — falls back to Mobile photo if empty)
                          </label>
                          {Boolean(
                            localSiteBanners.homeHeroDesktopImageUrl &&
                              localSiteBanners.homeHeroDesktopImageUrl.trim()
                          ) && (
                            <button
                              type="button"
                              onClick={() =>
                                updateSiteBannerField(
                                  'homeHeroDesktopImageUrl',
                                  '',
                                  'Hero Desktop Photo Reset to Same as Mobile',
                                  true
                                )
                              }
                              className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                            >
                              Reset Desktop to Same as Mobile
                            </button>
                          )}
                        </div>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-2">
                          <input
                            type="text"
                            value={localSiteBanners.homeHeroDesktopImageUrl || ''}
                            onChange={(e) =>
                              updateSiteBannerField(
                                'homeHeroDesktopImageUrl',
                                e.target.value,
                                'Homepage Desktop Hero Photo'
                              )
                            }
                            placeholder="Optional Desktop Hero Photo URL (leave empty to use Mobile/Primary photo on both)"
                            className="flex-1 px-3 py-2 text-xs bg-zinc-900/80 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                          />
                          <R2ImageUploadButton
                            ariaLabel="Upload Homepage Desktop Hero Image Banner"
                            label="Upload Desktop Version (Optional)"
                            compressionOptions={DESKTOP_BANNER_COMPRESSION_OPTIONS}
                            previousUrlToCleanup={localSiteBanners.homeHeroDesktopImageUrl}
                            onUploaded={(url) => {
                              const next = {
                                ...localSiteBanners,
                                homeHeroMediaType: 'image' as const,
                                homeHeroDesktopImageUrl: url,
                              };
                              setLocalSiteBanners(next);
                              onUpdateSiteBanners(next);
                              setBannerFeedback(
                                '✓ Uploaded & Activated Desktop Homepage Hero Photo Banner'
                              );
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3 pt-1">
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                            Hero Headline Text (Leave empty or click Clear to
                            hide text on homepage)
                          </label>
                          <div className="flex items-center gap-2">
                            {(
                              typeof localSiteBanners.heroHeadlineText === 'string'
                                ? localSiteBanners.heroHeadlineText
                                : localSiteBanners.homeHeroTitle || ''
                            ).trim().length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = {
                                    ...localSiteBanners,
                                    homeHeroTitle: '',
                                    heroHeadlineText: '',
                                  };
                                  setLocalSiteBanners(next);
                                  onUpdateSiteBanners(next);
                                  setBannerFeedback(
                                    '✓ Cleared & Hidden Hero Headline Text'
                                  );
                                }}
                                className="px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white border border-zinc-700 text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                              >
                                Clear / Hide Text
                              </button>
                            )}
                            {(
                              typeof localSiteBanners.heroHeadlineText === 'string'
                                ? localSiteBanners.heroHeadlineText
                                : localSiteBanners.homeHeroTitle || ''
                            ).trim() !== 'WINTER EDITION' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = {
                                    ...localSiteBanners,
                                    homeHeroTitle: 'WINTER EDITION',
                                    heroHeadlineText: 'WINTER EDITION',
                                  };
                                  setLocalSiteBanners(next);
                                  onUpdateSiteBanners(next);
                                  setBannerFeedback(
                                    '✓ Set Hero Headline to WINTER EDITION'
                                  );
                                }}
                                className="px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white border border-zinc-700 text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                              >
                                Reset to WINTER EDITION
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          type="text"
                          value={
                            typeof localSiteBanners.heroHeadlineText === 'string'
                              ? localSiteBanners.heroHeadlineText
                              : localSiteBanners.homeHeroTitle ?? ''
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            setLocalSiteBanners((prev) => ({
                              ...prev,
                              homeHeroTitle: val,
                              heroHeadlineText: val,
                            }));
                          }}
                          placeholder="e.g. WINTER EDITION (leave empty to hide headline)"
                          className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                          Hero Headline Text Size (5 Pre-Built Sizes)
                        </label>
                        <div className="grid grid-cols-5 gap-1.5">
                          {(
                            [
                              { id: 'xs', label: 'XS' },
                              { id: 'sm', label: 'SM' },
                              { id: 'md', label: 'MD (Default)' },
                              { id: 'lg', label: 'LG' },
                              { id: 'xl', label: 'XL (Biggest)' },
                            ] as const
                          ).map((szOpt) => {
                            const activeSize =
                              localSiteBanners.heroHeadlineSize || 'md';
                            const isSelected = activeSize === szOpt.id;
                            return (
                              <button
                                key={szOpt.id}
                                type="button"
                                onClick={() => {
                                  const next = {
                                    ...localSiteBanners,
                                    heroHeadlineSize: szOpt.id,
                                  };
                                  setLocalSiteBanners(next);
                                  onUpdateSiteBanners(next);
                                  setBannerFeedback(
                                    `✓ Set Hero Headline Size to ${szOpt.label}`
                                  );
                                }}
                                className={`px-2 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-white text-zinc-950 border-white'
                                    : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:border-zinc-500 hover:text-white'
                                }`}
                              >
                                {szOpt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <AdminTheEditSection
                products={products}
                selectedProductIds={localSiteBanners.homeTheEditProductIds}
                onSave={async (nextProductIds) => {
                  const next: SiteBannersConfig = {
                    ...localSiteBanners,
                    homeTheEditProductIds: nextProductIds,
                  };
                  setLocalSiteBanners(next);
                  await onUpdateSiteBanners(next);
                }}
              />

              {/* BANNER #2: HOMEPAGE MIDDLE FULL-WIDTH BANNER */}
              <div className="bg-[#18181C] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="border-b border-zinc-800 pb-3">
                  <span className="text-[10px] font-mono-tabular uppercase tracking-widest text-zinc-400 block">
                    BANNER SLOT #2 · HOMEPAGE MIDDLE SECTION (BETWEEN CATEGORIES
                    &amp; NEW ARRIVALS)
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-white mt-0.5">
                    2. Homepage — Middle Full-Width Campaign Banner (Kids
                    Collection Section)
                  </h2>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  <div className="lg:col-span-4 aspect-[4/3] rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800">
                    <ProductImage
                      src={localSiteBanners.homeMiddleBannerUrl}
                      alt="Homepage Middle Campaign Banner"
                      category="CHILDREN 6+"
                      styleType="Sport Chic"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="lg:col-span-8 space-y-4">
                    <div className="space-y-2.5">
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1.5">
                          Middle Banner Image URL (Primary / Mobile &amp; Default — Auto-Shrink &amp;
                          Upload Photo)
                        </label>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-2">
                          <input
                            type="text"
                            value={localSiteBanners.homeMiddleBannerUrl}
                            onChange={(e) =>
                              updateSiteBannerField(
                                'homeMiddleBannerUrl',
                                e.target.value,
                                'Homepage Middle Banner'
                              )
                            }
                            placeholder="https://..."
                            className="flex-1 px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                          />
                          <R2ImageUploadButton
                            ariaLabel="Upload Homepage Middle Banner Photo"
                            label="Upload & Shrink Photo"
                            previousUrlToCleanup={localSiteBanners.homeMiddleBannerUrl}
                            onUploaded={(url) =>
                              updateSiteBannerField(
                                'homeMiddleBannerUrl',
                                url,
                                'Homepage Middle Banner',
                                true
                              )
                            }
                          />
                        </div>
                      </div>

                      {/* Optional Desktop Override for Middle Banner */}
                      <div className="pt-2.5 border-t border-zinc-800/80 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                            Optional Desktop Middle Banner Override (2560&times;1600 Wide Desktop Crop — falls back to Mobile banner if empty)
                          </label>
                          {Boolean(
                            localSiteBanners.homeMiddleDesktopBannerUrl &&
                              localSiteBanners.homeMiddleDesktopBannerUrl.trim()
                          ) && (
                            <button
                              type="button"
                              onClick={() =>
                                updateSiteBannerField(
                                  'homeMiddleDesktopBannerUrl',
                                  '',
                                  'Middle Desktop Banner Reset to Same as Mobile',
                                  true
                                )
                              }
                              className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                            >
                              Reset Desktop to Same as Mobile
                            </button>
                          )}
                        </div>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-2">
                          <input
                            type="text"
                            value={localSiteBanners.homeMiddleDesktopBannerUrl || ''}
                            onChange={(e) =>
                              updateSiteBannerField(
                                'homeMiddleDesktopBannerUrl',
                                e.target.value,
                                'Homepage Desktop Middle Banner'
                              )
                            }
                            placeholder="Optional Desktop Banner URL (leave empty to use Mobile/Primary banner on both)"
                            className="flex-1 px-3 py-2 text-xs bg-zinc-900/80 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                          />
                          <R2ImageUploadButton
                            ariaLabel="Upload Homepage Desktop Middle Banner Photo"
                            label="Upload Desktop Version (Optional)"
                            compressionOptions={DESKTOP_BANNER_COMPRESSION_OPTIONS}
                            previousUrlToCleanup={localSiteBanners.homeMiddleDesktopBannerUrl}
                            onUploaded={(url) =>
                              updateSiteBannerField(
                                'homeMiddleDesktopBannerUrl',
                                url,
                                'Homepage Desktop Middle Banner',
                                true
                              )
                            }
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                          Middle Banner Title
                        </label>
                        <input
                          type="text"
                          value={localSiteBanners.homeMiddleTitle}
                          onChange={(e) =>
                            updateSiteBannerField(
                              'homeMiddleTitle',
                              e.target.value
                            )
                          }
                          className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                          Middle Banner Subtitle
                        </label>
                        <input
                          type="text"
                          value={localSiteBanners.homeMiddleSubtitle}
                          onChange={(e) =>
                            updateSiteBannerField(
                              'homeMiddleSubtitle',
                              e.target.value
                            )
                          }
                          className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* BANNERS #3A, #3B, #3C: HOMEPAGE 3 BOTTOM "DISCOVER THE HOUSE" BANNERS */}
              <div className="bg-[#18181C] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="border-b border-zinc-800 pb-3">
                  <span className="text-[10px] font-mono-tabular uppercase tracking-widest text-zinc-400 block">
                    BANNER SLOTS #3A, #3B, #3C · HOMEPAGE BOTTOM 3-COLUMN
                    SECTION (&ldquo;DISCOVER THE HOUSE&rdquo;)
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-white mt-0.5">
                    3. Homepage — 3 End Section Banners (New Arrivals, Gifts,
                    Showroom)
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* 3A: New Arrivals Card */}
                  <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-4 space-y-3">
                    <div className="text-xs font-bold text-white uppercase tracking-wider">
                      3A. Left Box — &ldquo;New Arrivals&rdquo;
                    </div>
                    <div className="aspect-[4/5] w-full rounded-lg overflow-hidden bg-zinc-950 border border-zinc-800">
                      <ProductImage
                        src={localSiteBanners.homeBottomNewArrivalsUrl}
                        alt="New Arrivals Bottom Banner"
                        category="Fur"
                        styleType="Fur"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <input
                      type="text"
                      value={localSiteBanners.homeBottomNewArrivalsUrl}
                      onChange={(e) =>
                        updateSiteBannerField(
                          'homeBottomNewArrivalsUrl',
                          e.target.value,
                          'Bottom Left Banner (New Arrivals)'
                        )
                      }
                      placeholder="Image URL..."
                      className="w-full px-2.5 py-1.5 text-xs bg-zinc-950 border border-zinc-700 rounded-lg text-white"
                    />
                    <div className="flex justify-end">
                      <R2ImageUploadButton
                        ariaLabel="Upload Bottom Left New Arrivals Banner"
                        onUploaded={(url) =>
                          updateSiteBannerField(
                            'homeBottomNewArrivalsUrl',
                            url,
                            'Bottom Left Banner (New Arrivals)',
                            true
                          )
                        }
                      />
                    </div>
                  </div>

                  {/* 3B: Gifts Card */}
                  <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-4 space-y-3">
                    <div className="text-xs font-bold text-white uppercase tracking-wider">
                      3B. Middle Box — &ldquo;Gifts (Bags &amp; Belts)&rdquo;
                    </div>
                    <div className="aspect-[4/5] w-full rounded-lg overflow-hidden bg-zinc-950 border border-zinc-800">
                      <ProductImage
                        src={localSiteBanners.homeBottomGiftsUrl}
                        alt="Gifts Bottom Banner"
                        category="Bags"
                        styleType="Accessories"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <input
                      type="text"
                      value={localSiteBanners.homeBottomGiftsUrl}
                      onChange={(e) =>
                        updateSiteBannerField(
                          'homeBottomGiftsUrl',
                          e.target.value,
                          'Bottom Middle Banner (Gifts)'
                        )
                      }
                      placeholder="Image URL..."
                      className="w-full px-2.5 py-1.5 text-xs bg-zinc-950 border border-zinc-700 rounded-lg text-white"
                    />
                    <div className="flex justify-end">
                      <R2ImageUploadButton
                        ariaLabel="Upload Bottom Middle Gifts Banner"
                        onUploaded={(url) =>
                          updateSiteBannerField(
                            'homeBottomGiftsUrl',
                            url,
                            'Bottom Middle Banner (Gifts)',
                            true
                          )
                        }
                      />
                    </div>
                  </div>

                  {/* 3C: Showroom Card */}
                  <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-4 space-y-3">
                    <div className="text-xs font-bold text-white uppercase tracking-wider">
                      3C. Right Box — &ldquo;Showroom&rdquo;
                    </div>
                    <div className="aspect-[4/5] w-full rounded-lg overflow-hidden bg-zinc-950 border border-zinc-800">
                      <ProductImage
                        src={localSiteBanners.homeBottomShowroomUrl}
                        alt="Showroom Bottom Banner"
                        category="Trench Coat"
                        styleType="Suede"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <input
                      type="text"
                      value={localSiteBanners.homeBottomShowroomUrl}
                      onChange={(e) =>
                        updateSiteBannerField(
                          'homeBottomShowroomUrl',
                          e.target.value,
                          'Bottom Right Banner (Showroom)'
                        )
                      }
                      placeholder="Image URL..."
                      className="w-full px-2.5 py-1.5 text-xs bg-zinc-950 border border-zinc-700 rounded-lg text-white"
                    />
                    <div className="flex justify-end">
                      <R2ImageUploadButton
                        ariaLabel="Upload Bottom Right Showroom Banner"
                        onUploaded={(url) =>
                          updateSiteBannerField(
                            'homeBottomShowroomUrl',
                            url,
                            'Bottom Right Banner (Showroom)',
                            true
                          )
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* BANNER #4: SHOWROOM PAGE (/showroom) TOP HERO BANNER */}
              <div className="bg-[#18181C] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="border-b border-zinc-800 pb-3">
                  <span className="text-[10px] font-mono-tabular uppercase tracking-widest text-zinc-400 block">
                    BANNER SLOT #4 · SHOWROOM PAGE (/showroom) TOP HERITAGE
                    IMAGE
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-white mt-0.5">
                    4. Showroom Page (/showroom) — Main Heritage Banner Image
                  </h2>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  <div className="lg:col-span-4 aspect-[4/5] max-h-72 rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800">
                    <ProductImage
                      src={localSiteBanners.showroomHeroBannerUrl}
                      alt="Showroom Page Hero Banner"
                      category="Trench Coat"
                      styleType="Suede"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="lg:col-span-8 space-y-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1.5">
                        Showroom Page Banner Image URL (Primary / Mobile &amp; Default — Auto-Shrink
                        &amp; Upload Photo)
                      </label>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-2">
                        <input
                          type="text"
                          value={localSiteBanners.showroomHeroBannerUrl}
                          onChange={(e) =>
                            updateSiteBannerField(
                              'showroomHeroBannerUrl',
                              e.target.value,
                              'Showroom Page Banner'
                            )
                          }
                          placeholder="https://..."
                          className="flex-1 px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                        />
                        <R2ImageUploadButton
                          ariaLabel="Upload Showroom Page Banner Photo"
                          label="Upload & Shrink Photo"
                          onUploaded={(url) =>
                            updateSiteBannerField(
                              'showroomHeroBannerUrl',
                              url,
                              'Showroom Page Banner',
                              true
                            )
                          }
                        />
                      </div>
                    </div>

                    {/* Optional Desktop Override for Showroom Page Banner */}
                    <div className="pt-2.5 border-t border-zinc-800/80 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                          Optional Desktop Showroom Banner Override (2560&times;1600 Wide Desktop Crop — falls back to Mobile banner if empty)
                        </label>
                        {Boolean(
                          localSiteBanners.showroomHeroDesktopBannerUrl &&
                            localSiteBanners.showroomHeroDesktopBannerUrl.trim()
                        ) && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSiteBannerField(
                                'showroomHeroDesktopBannerUrl',
                                '',
                                'Showroom Desktop Banner Reset to Same as Mobile',
                                true
                              )
                            }
                            className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                          >
                            Reset Desktop to Same as Mobile
                          </button>
                        )}
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-2">
                        <input
                          type="text"
                          value={localSiteBanners.showroomHeroDesktopBannerUrl || ''}
                          onChange={(e) =>
                            updateSiteBannerField(
                              'showroomHeroDesktopBannerUrl',
                              e.target.value,
                              'Showroom Desktop Page Banner'
                            )
                          }
                          placeholder="Optional Desktop Showroom Banner URL (leave empty to use Mobile/Primary banner on both)"
                          className="flex-1 px-3 py-2 text-xs bg-zinc-900/80 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                        />
                        <R2ImageUploadButton
                          ariaLabel="Upload Showroom Desktop Page Banner Photo"
                          label="Upload Desktop Version (Optional)"
                          compressionOptions={DESKTOP_BANNER_COMPRESSION_OPTIONS}
                          onUploaded={(url) =>
                            updateSiteBannerField(
                              'showroomHeroDesktopBannerUrl',
                              url,
                              'Showroom Desktop Page Banner',
                              true
                            )
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* BANNER #5: ORDER CONFIRMATION EMAIL BANNER & RESEND SETTINGS */}
              <div className="bg-[#18181C] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
                  <div>
                    <span className="text-[10px] font-mono-tabular uppercase tracking-widest text-emerald-400 block">
                      BANNER SLOT #5 · TRANSACTIONAL ORDER CONFIRMATION EMAIL (RESEND)
                    </span>
                    <h2 className="text-base sm:text-lg font-bold text-white mt-0.5 flex items-center gap-2">
                      <Mail className="w-4 h-4 text-zinc-300" />
                      <span>5. Order Confirmation Email Banner &amp; Resend Settings</span>
                    </h2>
                    <p className="text-xs text-zinc-400 mt-1">
                      One single campaign banner automatically scales edge-to-edge across iPhone, Samsung, Google Pixel, and laptop email apps. Uploaded images are automatically converted to a 1200px email-safe <strong className="text-white">.JPG (&lt; 200 KB)</strong> in Cloudflare R2 so Gmail, Apple Mail, and Outlook render it with 100% reliability.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Live Email Preview Card */}
                  <div className="lg:col-span-5 bg-white text-zinc-950 border border-zinc-800 rounded-xl overflow-hidden shadow-sm">
                    <div className="bg-white px-4 py-3 border-b border-zinc-950 text-center">
                      <img
                        src="https://images.samoweave.com/logo/samo-weave-logo.png"
                        alt="SAMO"
                        className="h-6 w-auto mx-auto object-contain"
                      />
                    </div>
                    <div className="p-3.5 border-b border-zinc-200 text-[11px] space-y-1 bg-zinc-50">
                      <div className="text-[9px] font-bold uppercase tracking-widest text-zinc-500">
                        ORDER RECEIPT PREVIEW · 600PX FLUID EMAIL
                      </div>
                      <div className="font-bold text-zinc-950 uppercase">
                        ORDER CONFIRMED — SAMO (#SAMO-8492)
                      </div>
                      <div className="text-[10px] text-zinc-600">
                        Itemized Garment Receipt · Subtotal · Delivery · Total (USD)
                      </div>
                    </div>

                    {localSiteBanners.orderEmailPromoEnabled &&
                      (localSiteBanners.orderEmailPromoCode || 'SAMO10').trim() && (() => {
                        const previewPromoBg = (
                          localSiteBanners.orderEmailPromoBannerUrl || ''
                        ).trim();
                        const previewPromoDesc = (
                          localSiteBanners.orderEmailPromoDescription !== undefined
                            ? localSiteBanners.orderEmailPromoDescription
                            : 'Enjoy 10% off your next order'
                        )
                          .trim()
                          .replace(/\s+at\s+samoweave\.com\.?$/i, '')
                          .trim();
                        const hasBg =
                          previewPromoBg.startsWith('https://') ||
                          previewPromoBg.startsWith('http://');
                        return (
                          <div className="p-0 bg-white border-b border-zinc-200">
                            {hasBg ? (
                              <div
                                className="relative border-y border-zinc-950 bg-zinc-900 bg-cover bg-center overflow-hidden"
                                style={{
                                  backgroundImage: `url("${previewPromoBg}")`,
                                }}
                              >
                                <div
                                  className="p-5 text-center space-y-2"
                                  style={{
                                    backgroundColor: 'rgba(9, 9, 11, 0.46)',
                                  }}
                                >
                                  <div className="text-xs font-extrabold uppercase tracking-[0.2em] text-white">
                                    YOU GOT 10% OFF
                                  </div>
                                  {previewPromoDesc && (
                                    <div className="text-[11px] text-zinc-100 leading-relaxed">
                                      {previewPromoDesc}
                                    </div>
                                  )}
                                  <div className="pt-1">
                                    <span className="inline-block px-4 py-1.5 border border-dashed border-white bg-white font-mono text-xs font-bold tracking-[0.22em] text-zinc-950 uppercase">
                                      {(
                                        localSiteBanners.orderEmailPromoCode ||
                                        'SAMO10'
                                      ).trim()}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="p-4 bg-[#FAF9F7] border border-zinc-950 text-center space-y-2">
                                <div className="text-xs font-extrabold uppercase tracking-[0.2em] text-zinc-950">
                                  YOU GOT 10% OFF
                                </div>
                                {previewPromoDesc && (
                                  <div className="text-[11px] text-zinc-700 leading-relaxed">
                                    {previewPromoDesc}
                                  </div>
                                )}
                                <div className="pt-1">
                                  <span className="inline-block px-4 py-1.5 border border-dashed border-zinc-950 bg-white font-mono text-xs font-bold tracking-[0.22em] text-zinc-950 uppercase">
                                    {(
                                      localSiteBanners.orderEmailPromoCode ||
                                      'SAMO10'
                                    ).trim()}
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                    {/* Dual CTA Buttons Fitted Cleanly Between the Two Full-Bleed Banners */}
                    <div className="p-3.5 space-y-2 bg-white border-y border-zinc-950">
                      <div className="w-full py-2.5 bg-zinc-950 text-white text-center text-[10px] font-bold uppercase tracking-[0.18em]">
                        EXPLORE NEW ARRIVALS
                      </div>
                      <a
                        href="https://api.whatsapp.com/send/?phone=96170224767&text&type=phone_number&app_absent=0"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block w-full py-2.5 bg-white text-zinc-950 border border-zinc-950 text-center text-[10px] font-bold uppercase tracking-[0.18em] hover:bg-zinc-100 transition-colors"
                      >
                        CONTACT US
                      </a>
                    </div>

                    {localSiteBanners.orderEmailBannerUrl &&
                    localSiteBanners.orderEmailBannerUrl.trim() ? (
                      <div className="relative bg-zinc-100 border-b border-zinc-200">
                        <img
                          src={localSiteBanners.orderEmailBannerUrl}
                          alt="Order Email Campaign Banner Preview"
                          className="w-full h-auto block object-cover max-h-56"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const prevUrl = localSiteBanners.orderEmailBannerUrl;
                            updateSiteBannerField(
                              'orderEmailBannerUrl',
                              '',
                              'Removed Order Email Campaign Banner',
                              true
                            );
                            if (prevUrl) {
                              await deleteMediaFromR2(prevUrl);
                            }
                          }}
                          className="absolute top-2 right-2 px-2.5 py-1 rounded bg-black/80 hover:bg-red-900 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove Banner</span>
                        </button>
                      </div>
                    ) : (
                      <div className="py-10 px-4 text-center bg-zinc-100 border-b border-zinc-200 text-xs text-zinc-500">
                        No email campaign banner uploaded yet. Upload a 4:3 (1200×900) banner on the right to display it below the email CTA buttons.
                      </div>
                    )}
                    <div className="px-3.5 py-2.5 bg-[#D4D4D4] border-t border-zinc-950 text-center text-[10px] text-zinc-800">
                      Questions about your order? Contact our Client Concierge:{' '}
                      <span className="font-bold text-zinc-950 underline">
                        support@samoweave.com
                      </span>
                    </div>
                  </div>

                  {/* Email Banner Upload & Resend Settings Controls */}
                  <div className="lg:col-span-7 space-y-4">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1.5">
                        Order Email Campaign Banner URL (Auto-Converted to 1200px .JPG in R2)
                      </label>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-2">
                        <input
                          type="text"
                          value={localSiteBanners.orderEmailBannerUrl || ''}
                          onChange={(e) =>
                            updateSiteBannerField(
                              'orderEmailBannerUrl',
                              e.target.value,
                              'Order Email Banner URL'
                            )
                          }
                          placeholder="https://images.samoweave.com/banners/order-email-banner-....jpg"
                          className="flex-1 px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                        />
                        <R2EmailBannerJpgUploadButton
                          ariaLabel="Upload Order Confirmation Email Banner JPG"
                          onUploaded={async (url) => {
                            const oldUrl = localSiteBanners.orderEmailBannerUrl;
                            if (oldUrl && oldUrl !== url) {
                              await deleteMediaFromR2(oldUrl);
                            }
                            updateSiteBannerField(
                              'orderEmailBannerUrl',
                              url,
                              'Order Email Campaign Banner (.JPG)',
                              true
                            );
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1.5">
                        Banner Click Destination URL (Where Customers Go When Tapping the Banner)
                      </label>
                      <input
                        type="text"
                        value={
                          localSiteBanners.orderEmailBannerLinkUrl ||
                          'https://samoweave.com/new-arrivals/women'
                        }
                        onChange={(e) =>
                          updateSiteBannerField(
                            'orderEmailBannerLinkUrl',
                            e.target.value,
                            'Order Email Banner Link URL'
                          )
                        }
                        placeholder="https://samoweave.com/new-arrivals/women"
                        className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                          Sender Address (From)
                        </label>
                        <input
                          type="text"
                          value={
                            localSiteBanners.orderEmailSenderAddress ||
                            'orders@samoweave.com'
                          }
                          onChange={(e) =>
                            updateSiteBannerField(
                              'orderEmailSenderAddress',
                              e.target.value,
                              'Order Email Sender Address'
                            )
                          }
                          placeholder="orders@samoweave.com"
                          className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                          BCC Store Copy Address
                        </label>
                        <input
                          type="text"
                          value={
                            localSiteBanners.orderEmailBccAddress !== undefined
                              ? localSiteBanners.orderEmailBccAddress
                              : 'orders@samoweave.com'
                          }
                          onChange={(e) =>
                            updateSiteBannerField(
                              'orderEmailBccAddress',
                              e.target.value,
                              'Order Email BCC Address'
                            )
                          }
                          placeholder="orders@samoweave.com"
                          className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                          Reply-To Concierge
                        </label>
                        <input
                          type="text"
                          value={
                            localSiteBanners.orderEmailReplyToAddress ||
                            'info@samoweave.com'
                          }
                          onChange={(e) =>
                            updateSiteBannerField(
                              'orderEmailReplyToAddress',
                              e.target.value,
                              'Order Email Reply-To Address'
                            )
                          }
                          placeholder="info@samoweave.com"
                          className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Next-Order VIP Promo Gift Card Controls */}
                    <div className="p-3.5 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-wider text-white">
                            Next-Order Client Promo Gift Section (Inside Order Receipt Email)
                          </div>
                          <div className="text-[10px] text-zinc-400">
                            Reward clients who just ordered with a private promo code card displayed right above the email banner.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateSiteBannerField(
                              'orderEmailPromoEnabled',
                              !localSiteBanners.orderEmailPromoEnabled,
                              !localSiteBanners.orderEmailPromoEnabled
                                ? 'Order Email Promo Gift Section Enabled'
                                : 'Order Email Promo Gift Section Disabled',
                              true
                            )
                          }
                          className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                            localSiteBanners.orderEmailPromoEnabled
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              : 'bg-zinc-800 text-zinc-400 border-zinc-700 hover:text-white'
                          }`}
                        >
                          {localSiteBanners.orderEmailPromoEnabled
                            ? 'Promo Gift Section: ON'
                            : 'Promo Gift Section: OFF'}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                            Promo Code (Make sure code is active in Promo Codes tab)
                          </label>
                          <input
                            type="text"
                            value={
                              localSiteBanners.orderEmailPromoCode !== undefined
                                ? localSiteBanners.orderEmailPromoCode
                                : 'SAMO10'
                            }
                            onChange={(e) =>
                              updateSiteBannerField(
                                'orderEmailPromoCode',
                                e.target.value.toUpperCase(),
                                'Order Email Promo Gift Code'
                              )
                            }
                            placeholder="SAMO10"
                            className="w-full px-3 py-2 text-xs font-mono uppercase bg-zinc-950 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                            Reward Description Message (Optional)
                          </label>
                          <input
                            type="text"
                            value={
                              localSiteBanners.orderEmailPromoDescription !==
                              undefined
                                ? localSiteBanners.orderEmailPromoDescription
                                : 'Enjoy 10% off your next order'
                            }
                            onChange={(e) =>
                              updateSiteBannerField(
                                'orderEmailPromoDescription',
                                e.target.value,
                                'Order Email Promo Description'
                              )
                            }
                            placeholder="Enjoy 10% off your next order"
                            className="w-full px-3 py-2 text-xs bg-zinc-950 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Promo Code Background Banner Upload (1200 x 450 px · 8:3 Wide JPG) */}
                      <div className="pt-2 border-t border-zinc-800/80 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                            Promo Code Background Banner (Recommended: 1200 × 450 px · 8:3 Wide · Auto-Converted to .JPG in R2)
                          </label>
                          {localSiteBanners.orderEmailPromoBannerUrl &&
                            localSiteBanners.orderEmailPromoBannerUrl.trim() && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const prevUrl =
                                    localSiteBanners.orderEmailPromoBannerUrl;
                                  updateSiteBannerField(
                                    'orderEmailPromoBannerUrl',
                                    '',
                                    'Removed Promo Code Background Banner',
                                    true
                                  );
                                  if (prevUrl) {
                                    await deleteMediaFromR2(prevUrl);
                                  }
                                }}
                                className="px-2 py-1 rounded bg-red-950/70 hover:bg-red-900 text-red-200 border border-red-800/70 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Remove</span>
                              </button>
                            )}
                        </div>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-2">
                          <input
                            type="text"
                            value={localSiteBanners.orderEmailPromoBannerUrl || ''}
                            onChange={(e) =>
                              updateSiteBannerField(
                                'orderEmailPromoBannerUrl',
                                e.target.value,
                                'Order Email Promo Background Banner URL'
                              )
                            }
                            placeholder="https://images.samoweave.com/banners/promo-bg-....jpg (optional)"
                            className="flex-1 px-3 py-2 text-xs bg-zinc-950 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                          />
                          <R2EmailBannerJpgUploadButton
                            ariaLabel="Upload Promo Code Background Banner JPG"
                            label="Upload Promo Banner (.JPG)"
                            onUploaded={async (url) => {
                              const oldUrl =
                                localSiteBanners.orderEmailPromoBannerUrl;
                              if (oldUrl && oldUrl !== url) {
                                await deleteMediaFromR2(oldUrl);
                              }
                              updateSiteBannerField(
                                'orderEmailPromoBannerUrl',
                                url,
                                'Order Email Promo Background Banner (.JPG)',
                                true
                              );
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Live Resend Test Email Sender */}
                    <div className="pt-3 border-t border-zinc-800 space-y-2.5">
                      <div className="text-[11px] text-zinc-400">
                        Test your live Resend integration and preview the exact HTML order receipt + promo card + banner in your inbox:
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <input
                          type="email"
                          value={testEmailRecipient}
                          onChange={(e) => setTestEmailRecipient(e.target.value)}
                          placeholder="Enter recipient email (e.g. orders@samoweave.com)"
                          aria-label="Test order email recipient address"
                          className="flex-1 px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-xl text-white focus:border-emerald-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={testEmailSending}
                          onClick={async () => {
                            const targetEmail = (
                              testEmailRecipient ||
                              currentUser?.email ||
                              siteBanners.orderEmailBccAddress ||
                              'orders@samoweave.com'
                            ).trim();
                            if (!targetEmail || !targetEmail.includes('@')) {
                              const errMsg =
                                'Please enter a valid recipient email address to send the test order email.';
                              setTestEmailStatus({ ok: false, message: errMsg });
                              setBannerFeedback(`Notice: ${errMsg}`);
                              return;
                            }
                            setTestEmailSending(true);
                            setTestEmailStatus(null);
                            setBannerFeedback(
                              `Sending test order confirmation email to ${targetEmail} via Resend...`
                            );
                            try {
                              const sampleOrder = orders[0]
                                ? {
                                    ...orders[0],
                                    customerEmail: targetEmail,
                                    orderedItems: Array.isArray(
                                      orders[0].orderedItems
                                    )
                                      ? orders[0].orderedItems.map((it) => {
                                          if (it.imageUrl) return it;
                                          const matchedP = products.find(
                                            (p) => p.id === it.productId
                                          );
                                          const varImg =
                                            it.selectedColor &&
                                            Array.isArray(
                                              matchedP?.colorVariants
                                            )
                                              ? matchedP.colorVariants.find(
                                                  (v) =>
                                                    v.colorName
                                                      .trim()
                                                      .toLowerCase() ===
                                                    it.selectedColor!
                                                      .trim()
                                                      .toLowerCase()
                                                )?.imageUrl
                                              : undefined;
                                          const resolvedImg =
                                            varImg ||
                                            matchedP?.imageUrl ||
                                            orders[0].primaryProductImage ||
                                            '';
                                          return resolvedImg
                                            ? { ...it, imageUrl: resolvedImg }
                                            : it;
                                        })
                                      : undefined,
                                  }
                                : {
                                    id: 'ord-test',
                                    orderNumber: 'SAMO-8492',
                                    customerName: 'SAMO Client Preview',
                                    customerEmail: targetEmail,
                                    customerPhone: '+961 70 123 456',
                                    shippingLocation: 'Downtown Beirut, Lebanon',
                                    deliveryMethod: 'Standard Delivery',
                                    paymentMethod: 'COD',
                                    subtotal: 495,
                                    discountAmount: 0,
                                    deliveryFee: 0,
                                    totalPrice: 495,
                                    primaryProductImage:
                                      products[0]?.imageUrl || '',
                                    orderedItems: [
                                      {
                                        productId:
                                          products[0]?.id || 'samo-sample-1',
                                        productName:
                                          products[0]?.name ||
                                          'ARCHITECTURAL ITALIAN COW LEATHER JACKET',
                                        imageUrl: products[0]?.imageUrl || '',
                                        garmentCode:
                                          products[0]?.garmentCode || 'W-1042',
                                        selectedColor: 'Obsidian Black',
                                        selectedSize: 'M',
                                        quantity: 1,
                                        unitPrice: 495,
                                      },
                                    ],
                                    createdAt: new Date().toISOString(),
                                  };

                              const authHeaders = await getAdminAuthHeaders({
                                'Content-Type': 'application/json',
                              });
                              const res = await fetch(
                                '/api/order-confirmation-email',
                                {
                                  method: 'POST',
                                  headers: authHeaders,
                                  body: JSON.stringify({
                                    order: sampleOrder,
                                    bannerUrl:
                                      localSiteBanners.orderEmailBannerUrl || '',
                                    bannerLinkUrl:
                                      localSiteBanners.orderEmailBannerLinkUrl ||
                                      'https://samoweave.com/new-arrivals/women',
                                    senderAddress:
                                      localSiteBanners.orderEmailSenderAddress ||
                                      'orders@samoweave.com',
                                    bccAddress:
                                      localSiteBanners.orderEmailBccAddress !==
                                      undefined
                                        ? localSiteBanners.orderEmailBccAddress
                                        : 'orders@samoweave.com',
                                    replyToAddress:
                                      localSiteBanners.orderEmailReplyToAddress ||
                                      'info@samoweave.com',
                                    promoGiftEnabled: Boolean(
                                      localSiteBanners.orderEmailPromoEnabled
                                    ),
                                    promoGiftCode:
                                      localSiteBanners.orderEmailPromoCode !==
                                      undefined
                                        ? localSiteBanners.orderEmailPromoCode
                                        : 'SAMO10',
                                    promoGiftDescription:
                                      localSiteBanners.orderEmailPromoDescription !==
                                      undefined
                                        ? localSiteBanners.orderEmailPromoDescription
                                        : 'Enjoy 10% off your next order',
                                    promoGiftBannerUrl:
                                      localSiteBanners.orderEmailPromoBannerUrl ||
                                      '',
                                  }),
                                }
                              );
                              const data = await res.json().catch(() => ({}));
                              if (data?.ok) {
                                const okMsg = `✓ Test Order Confirmation Email sent to ${targetEmail} (Resend ID: ${data.id || 'delivered'})`;
                                setTestEmailStatus({ ok: true, message: okMsg });
                                setBannerFeedback(okMsg);
                              } else {
                                const errMsg =
                                  data?.error ||
                                  'Could not send test email. Verify RESEND_API_KEY in Cloudflare secrets.';
                                setTestEmailStatus({
                                  ok: false,
                                  message: errMsg,
                                });
                                setBannerFeedback(`Notice: ${errMsg}`);
                              }
                            } catch (err) {
                              const errMsg =
                                err instanceof Error
                                  ? err.message
                                  : 'Failed to reach /api/order-confirmation-email';
                              setTestEmailStatus({ ok: false, message: errMsg });
                              setBannerFeedback(`Notice: ${errMsg}`);
                            } finally {
                              setTestEmailSending(false);
                            }
                          }}
                          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-zinc-950 text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-sm"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>
                            {testEmailSending
                              ? 'Sending Test Email...'
                              : 'Send Test Order Email'}
                          </span>
                        </button>
                      </div>
                      {testEmailStatus && (
                        <div
                          className={`text-[11px] font-medium px-3 py-2 rounded-lg border ${
                            testEmailStatus.ok
                              ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                              : 'bg-amber-950/60 border-amber-700/60 text-amber-300'
                          }`}
                        >
                          {testEmailStatus.message}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =====================================================================
              SECTION 4: CATEGORIES & IN-FEED CATEGORY BANNERS (BETWEEN PRODUCTS)
             ===================================================================== */}
          {activeTab === 'categories' && (
            <div className="space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white uppercase tracking-wider">
                    Categories, Display Order &amp; Mid-Page Product Banners
                  </h1>
                  <p className="text-xs text-zinc-400 mt-1">
                    All categories are organized under 2 main departments:{' '}
                    <strong className="text-white">Women</strong> &amp;{' '}
                    <strong className="text-white">Kids</strong>. Rearrange
                    website category order using either{' '}
                    <strong className="text-white">
                      Order Numbers (1, 2, 3... or decimals like 1.5, 2.5)
                    </strong>{' '}
                    or the instant{' '}
                    <strong className="text-white">
                      Move Up (↑) / Move Down (↓)
                    </strong>{' '}
                    buttons. Delete any banner image at any time so no banner
                    appears in that category.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 self-start shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSiteBanners(localSiteBanners);
                      setCatFeedback(
                        '✓ All category banners saved & published.'
                      );
                    }}
                    className="px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    Save &amp; Publish Banners
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const currentDept =
                        categoryAdminDeptView === 'kids' ? 'kids' : 'women';
                      setNewCatDept(currentDept);
                      const nextNum =
                        getCategoriesByDepartment(categories, currentDept)
                          .length + 1;
                      setNewCatOrderInput(String(nextNum));
                      setIsAddCategoryModalOpen(true);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-white text-zinc-950 text-xs font-bold uppercase tracking-wider hover:bg-zinc-200 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add New Category</span>
                  </button>
                </div>
              </div>

              {/* 2 Main Departments Switcher: Women & Kids */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#18181C] border border-zinc-800 rounded-2xl p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCategoryAdminDeptView('all')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                      categoryAdminDeptView === 'all'
                        ? 'bg-white text-zinc-950'
                        : 'bg-zinc-900 text-zinc-300 hover:text-white border border-zinc-800'
                    }`}
                  >
                    All Departments (Women &amp; Kids)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategoryAdminDeptView('women')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                      categoryAdminDeptView === 'women'
                        ? 'bg-white text-zinc-950'
                        : 'bg-zinc-900 text-zinc-300 hover:text-white border border-zinc-800'
                    }`}
                  >
                    1. Women (
                    {getCategoriesByDepartment(categories, 'women').length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategoryAdminDeptView('kids')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                      categoryAdminDeptView === 'kids'
                        ? 'bg-white text-zinc-950'
                        : 'bg-zinc-900 text-zinc-300 hover:text-white border border-zinc-800'
                    }`}
                  >
                    2. Kids (
                    {getCategoriesByDepartment(categories, 'kids').length})
                  </button>
                </div>

                <div className="text-[11px] text-zinc-400">
                  Tip: Type <code className="text-white">1.5</code> or{' '}
                  <code className="text-white">2.5</code> to insert between
                  categories, or click <code className="text-white">↑</code> /{' '}
                  <code className="text-white">↓</code> to swap instantly.
                </div>
              </div>

              {/* DEPARTMENT 1: WOMEN CATEGORIES & IN-FEED BANNERS */}
              {(categoryAdminDeptView === 'all' ||
                categoryAdminDeptView === 'women') && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider">
                        1. Women Categories &amp; In-Feed Banners (
                        {getCategoriesByDepartment(categories, 'women').length})
                      </h2>
                      <p className="text-[11px] text-zinc-400">
                        Displayed in this exact numbered order on the Women
                        navigation bar, category tabs, and homepage showcase.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {onRenumberDepartmentCategories && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onRenumberDepartmentCategories('women');
                            setCatOrderDrafts({});
                            setCatFeedback(
                              '✓ Cleanly re-numbered Women categories sequentially (1, 2, 3...).'
                            );
                          }}
                          className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                        >
                          Clean Numbering (1, 2, 3...)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setNewCatDept('women');
                          const nextNum =
                            getCategoriesByDepartment(categories, 'women')
                              .length + 1;
                          setNewCatOrderInput(String(nextNum));
                          setIsAddCategoryModalOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 text-[11px] font-bold uppercase tracking-wider cursor-pointer flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Women Category</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {getCategoriesByDepartment(categories, 'women').map(
                      (cat, idx, deptArr) => {
                        const bKey = getCategoryBannerKey('women', cat.name);
                        const storedBanner =
                          localSiteBanners.categoryBanners?.[bKey];
                        const bannerCfg =
                          storedBanner ||
                          buildDefaultCategoryBannerForCategory(
                            'women',
                            cat.name,
                            bKey
                          );
                        const isBannerActive =
                          Boolean(bannerCfg.enabled) &&
                          Boolean(
                            (bannerCfg.imageUrl && bannerCfg.imageUrl.trim()) ||
                              (bannerCfg.desktopImageUrl &&
                                bannerCfg.desktopImageUrl.trim()) ||
                              (bannerCfg.videoUrl && bannerCfg.videoUrl.trim()) ||
                              (bannerCfg.desktopVideoUrl &&
                                bannerCfg.desktopVideoUrl.trim())
                          );
                        const currentOrderNum = cat.sortOrder ?? idx + 1;
                        const draftVal =
                          catOrderDrafts[cat.id] !== undefined
                            ? catOrderDrafts[cat.id]
                            : String(currentOrderNum);

                        const isCategoryLive = cat.active !== false;

                        return (
                          <div
                            key={cat.id}
                            className={`bg-[#18181C] border rounded-2xl p-4 sm:p-5 space-y-4 transition-opacity ${
                              isCategoryLive
                                ? 'border-zinc-800'
                                : 'border-amber-800/70 opacity-85'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                              <div className="space-y-1">
                                <div className="text-xs font-bold uppercase text-white flex flex-wrap items-center gap-2">
                                  <span className="px-2 py-0.5 rounded bg-white text-zinc-950 font-mono-tabular text-[11px] font-extrabold">
                                    #{idx + 1}
                                  </span>
                                  <span>Women · {cat.name}</span>
                                  {!isCategoryLive && (
                                    <span className="px-2 py-0.5 rounded bg-amber-950/90 text-amber-300 border border-amber-700/70 text-[9.5px] font-bold uppercase tracking-wider">
                                      Hidden on Website
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCategory(cat);
                                      setEditCatName(cat.name);
                                      setEditCatDesc(cat.description || '');
                                      setEditCatSizeGuides(
                                        cat.sizeGuides ||
                                          inferDefaultSizeGuidesForCategory(cat.name)
                                      );
                                      setEditCatOrderInput(
                                        String(currentOrderNum)
                                      );
                                    }}
                                    aria-label={`Edit category section name ${cat.name}`}
                                    title="Edit Category Name & Order"
                                    className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Pencil className="w-2.5 h-2.5" />
                                    <span>Rename</span>
                                  </button>
                                </div>
                                <div className="text-[11px] text-zinc-400">
                                  Banner appears between products in /women (
                                  {cat.name}) · Tag:{' '}
                                  <code className="text-zinc-200">
                                    WOMEN · {cat.name.toUpperCase()}
                                  </code>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {onToggleCategoryActive && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const nextActive = !isCategoryLive;
                                      await onToggleCategoryActive(
                                        cat.id,
                                        nextActive
                                      );
                                      setCatFeedback(
                                        nextActive
                                          ? `✓ Turned ON "${cat.name}" category — now live on the website.`
                                          : `✓ Turned OFF "${cat.name}" category — hidden from the website until turned back ON.`
                                      );
                                    }}
                                    title={
                                      isCategoryLive
                                        ? 'Turn OFF this category on the website (keeps all products safe in Admin)'
                                        : 'Turn ON this category on the website'
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer ${
                                      isCategoryLive
                                        ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/70'
                                        : 'bg-amber-950/80 text-amber-300 border border-amber-700/70'
                                    }`}
                                  >
                                    {isCategoryLive ? (
                                      <>
                                        <Eye className="w-3 h-3" />
                                        <span>Category: ON</span>
                                      </>
                                    ) : (
                                      <>
                                        <EyeOff className="w-3 h-3" />
                                        <span>Category: OFF</span>
                                      </>
                                    )}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCategoryBanner(
                                      bKey,
                                      'women',
                                      cat.name,
                                      (prev) => {
                                        const nextEnabled = !isBannerActive;
                                        const fallbackDefault =
                                          buildDefaultCategoryBannerForCategory(
                                            'women',
                                            cat.name,
                                            bKey
                                          );
                                        return {
                                          ...prev,
                                          enabled: nextEnabled,
                                          imageUrl:
                                            nextEnabled &&
                                            (!prev.imageUrl ||
                                              !prev.imageUrl.trim())
                                              ? fallbackDefault.imageUrl
                                              : prev.imageUrl,
                                        };
                                      },
                                      `${cat.name} Banner ${
                                        isBannerActive
                                          ? 'Turned OFF (Hidden)'
                                          : 'Turned ON (Active)'
                                      }`
                                    )
                                  }
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer ${
                                    isBannerActive
                                      ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/70'
                                      : 'bg-zinc-900 text-zinc-400 border border-zinc-700'
                                  }`}
                                >
                                  {isBannerActive ? (
                                    <>
                                      <Eye className="w-3 h-3" />
                                      <span>Banner: ON</span>
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="w-3 h-3" />
                                      <span>Banner: OFF</span>
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setCategoryPendingDelete(cat)}
                                  aria-label={`Delete category ${cat.name}`}
                                  title="Delete Category"
                                  className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 border border-zinc-800 hover:border-red-800 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* ORDER NUMBER INPUT (Supports Decimals e.g. 1.5, 2.5) + QUICK MOVE UP / DOWN BUTTONS */}
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-900/90 border border-zinc-800 rounded-xl px-3 py-2">
                              <div className="flex items-center gap-2">
                                <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                                  Order # (or 1.5, 2.5):
                                </label>
                                <input
                                  type="number"
                                  step="any"
                                  min="0.1"
                                  value={draftVal}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    setCatOrderDrafts((prev) => ({
                                      ...prev,
                                      [cat.id]: raw,
                                    }));
                                  }}
                                  onBlur={async () => {
                                    const parsed = Number(draftVal);
                                    if (
                                      draftVal.trim() !== '' &&
                                      Number.isFinite(parsed) &&
                                      parsed > 0 &&
                                      onUpdateCategorySortOrder
                                    ) {
                                      await onUpdateCategorySortOrder(
                                        cat.id,
                                        parsed
                                      );
                                      setCatFeedback(
                                        `✓ Set "${cat.name}" display order to #${parsed}`
                                      );
                                    }
                                  }}
                                  onKeyDown={async (e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      const parsed = Number(draftVal);
                                      if (
                                        draftVal.trim() !== '' &&
                                        Number.isFinite(parsed) &&
                                        parsed > 0 &&
                                        onUpdateCategorySortOrder
                                      ) {
                                        await onUpdateCategorySortOrder(
                                          cat.id,
                                          parsed
                                        );
                                        setCatFeedback(
                                          `✓ Set "${cat.name}" display order to #${parsed}`
                                        );
                                      }
                                    }
                                  }}
                                  className="w-18 px-2 py-1 text-xs font-mono-tabular font-bold bg-zinc-950 border border-zinc-700 rounded text-white focus:border-white focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const parsed = Number(draftVal);
                                    if (
                                      draftVal.trim() !== '' &&
                                      Number.isFinite(parsed) &&
                                      parsed > 0 &&
                                      onUpdateCategorySortOrder
                                    ) {
                                      await onUpdateCategorySortOrder(
                                        cat.id,
                                        parsed
                                      );
                                      setCatFeedback(
                                        `✓ Set "${cat.name}" display order to #${parsed}`
                                      );
                                    }
                                  }}
                                  className="px-2 py-1 rounded bg-white text-zinc-950 text-[10px] font-bold uppercase tracking-wider hover:bg-zinc-200 cursor-pointer"
                                >
                                  Set #
                                </button>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] text-zinc-400 uppercase tracking-wider mr-1">
                                  Quick Move:
                                </span>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={async () => {
                                    if (onMoveCategoryOrder) {
                                      await onMoveCategoryOrder(
                                        'women',
                                        cat.id,
                                        'up'
                                      );
                                      setCatOrderDrafts({});
                                      setCatFeedback(
                                        `✓ Moved "${cat.name}" up to #${idx}`
                                      );
                                    }
                                  }}
                                  title="Move category earlier in website order"
                                  className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-35 text-white text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                  <span>Up</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === deptArr.length - 1}
                                  onClick={async () => {
                                    if (onMoveCategoryOrder) {
                                      await onMoveCategoryOrder(
                                        'women',
                                        cat.id,
                                        'down'
                                      );
                                      setCatOrderDrafts({});
                                      setCatFeedback(
                                        `✓ Moved "${cat.name}" down to #${idx + 2}`
                                      );
                                    }
                                  }}
                                  title="Move category later in website order"
                                  className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-35 text-white text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                  <span>Down</span>
                                </button>
                              </div>
                            </div>

                            {/* Banner Preview + Upload / Replace / Delete Controls */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                              <div className="sm:col-span-4 aspect-[4/3] rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800 relative">
                                {isBannerActive ? (
                                  <CategoryBannerMedia
                                    imageUrl={bannerCfg.imageUrl}
                                    desktopImageUrl={bannerCfg.desktopImageUrl}
                                    videoUrl={bannerCfg.videoUrl}
                                    desktopVideoUrl={bannerCfg.desktopVideoUrl}
                                    alt={`${cat.name} In-Feed Banner`}
                                    categoryName={cat.name}
                                    lazyVideo={true}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-[10px] text-zinc-500 uppercase tracking-wider text-center p-2">
                                    No Banner Active (Hidden on Website)
                                  </div>
                                )}
                              </div>

                              <div className="sm:col-span-8 space-y-2.5">
                                <div className="flex flex-col gap-1.5">
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                    In-Feed Banner Image URL for {cat.name} (Primary / Mobile &amp; Default)
                                  </label>
                                  <input
                                    type="text"
                                    value={bannerCfg.imageUrl}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      updateCategoryBanner(
                                        bKey,
                                        'women',
                                        cat.name,
                                        (prev) => ({
                                          ...prev,
                                          imageUrl: val,
                                          enabled: Boolean(
                                            val.trim() ||
                                              (prev.desktopImageUrl &&
                                                prev.desktopImageUrl.trim()) ||
                                              (prev.videoUrl &&
                                                prev.videoUrl.trim()) ||
                                              (prev.desktopVideoUrl &&
                                                prev.desktopVideoUrl.trim())
                                          ),
                                        })
                                      );
                                    }}
                                    placeholder="https://... (Leave empty or click Delete Banner for no banner)"
                                    className="w-full px-2.5 py-1.5 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                                  />
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                                    <span>Show after:</span>
                                    <select
                                      value={bannerCfg.insertAfterCount || 4}
                                      onChange={(e) =>
                                        updateCategoryBanner(
                                          bKey,
                                          'women',
                                          cat.name,
                                          (prev) => ({
                                            ...prev,
                                            insertAfterCount: Number(
                                              e.target.value
                                            ),
                                          }),
                                          `Updated ${cat.name} banner position`
                                        )
                                      }
                                      className="px-2 py-1 bg-zinc-900 border border-zinc-700 rounded text-xs text-white"
                                    >
                                      <option value={2}>2 products</option>
                                      <option value={4}>4 products</option>
                                      <option value={6}>6 products</option>
                                      <option value={8}>8 products</option>
                                    </select>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <R2ImageUploadButton
                                      compact={true}
                                      ariaLabel={`Upload banner photo for ${cat.name}`}
                                      label={
                                        bannerCfg.imageUrl &&
                                        bannerCfg.imageUrl.trim()
                                          ? 'Replace Photo'
                                          : 'Upload Banner'
                                      }
                                      onUploaded={(url) =>
                                        updateCategoryBanner(
                                          bKey,
                                          'women',
                                          cat.name,
                                          (prev) => ({
                                            ...prev,
                                            imageUrl: url,
                                            enabled: true,
                                          }),
                                          `Uploaded new banner for ${cat.name}`
                                        )
                                      }
                                    />
                                    {(isBannerActive ||
                                      bannerCfg.imageUrl ||
                                      bannerCfg.desktopImageUrl ||
                                      bannerCfg.videoUrl ||
                                      bannerCfg.desktopVideoUrl) && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setAdminConfirmAction({
                                            title: 'Are you sure you want to delete this banner?',
                                            description: `This will remove the ${cat.name} in-feed banner and permanently delete its uploaded media from storage.`,
                                            confirmLabel: 'Yes, Delete Banner',
                                            onConfirm: () =>
                                              updateCategoryBanner(
                                                bKey,
                                                'women',
                                                cat.name,
                                                (prev) => ({
                                                  ...prev,
                                                  imageUrl: '',
                                                  desktopImageUrl: '',
                                                  videoUrl: '',
                                                  desktopVideoUrl: '',
                                                  enabled: false,
                                                }),
                                                `Removed banner from ${cat.name} — no banner will appear in this category`
                                              ),
                                          })
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-red-200 border border-red-800/70 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                                      >
                                        Delete Banner
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* Optional Desktop Banner Override */}
                                <div className="pt-2 border-t border-zinc-800/80 space-y-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400">
                                      Optional Desktop Override (2560&times;1600 Wide Desktop Crop)
                                    </label>
                                    <span className="text-[9px] font-mono-tabular uppercase tracking-wider text-zinc-500">
                                      {bannerCfg.desktopImageUrl &&
                                      bannerCfg.desktopImageUrl.trim()
                                        ? 'Custom Desktop Active'
                                        : 'Using Mobile Banner'}
                                    </span>
                                  </div>
                                  <div className="flex flex-col gap-2">
                                    <input
                                      type="text"
                                      value={bannerCfg.desktopImageUrl || ''}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        updateCategoryBanner(
                                          bKey,
                                          'women',
                                          cat.name,
                                          (prev) => ({
                                            ...prev,
                                            desktopImageUrl: val,
                                            enabled: Boolean(
                                              val.trim() ||
                                                (prev.imageUrl &&
                                                  prev.imageUrl.trim()) ||
                                                (prev.videoUrl &&
                                                  prev.videoUrl.trim()) ||
                                                (prev.desktopVideoUrl &&
                                                  prev.desktopVideoUrl.trim())
                                            ),
                                          })
                                        );
                                      }}
                                      placeholder="Optional Desktop Banner URL (falls back to Mobile if empty)"
                                      className="w-full px-2.5 py-1.5 text-xs bg-zinc-900/80 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                                    />
                                    <div className="flex flex-wrap items-center gap-2">
                                      <R2ImageUploadButton
                                        compact={true}
                                        ariaLabel={`Upload desktop banner photo for ${cat.name}`}
                                        label="Upload Desktop Version (Optional)"
                                        compressionOptions={
                                          DESKTOP_BANNER_COMPRESSION_OPTIONS
                                        }
                                        onUploaded={(url) =>
                                          updateCategoryBanner(
                                            bKey,
                                            'women',
                                            cat.name,
                                            (prev) => ({
                                              ...prev,
                                              desktopImageUrl: url,
                                              enabled: true,
                                            }),
                                            `Uploaded desktop banner override for ${cat.name}`
                                          )
                                        }
                                      />
                                      {Boolean(
                                        bannerCfg.desktopImageUrl &&
                                          bannerCfg.desktopImageUrl.trim()
                                      ) && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateCategoryBanner(
                                              bKey,
                                              'women',
                                              cat.name,
                                              (prev) => ({
                                                ...prev,
                                                desktopImageUrl: '',
                                              }),
                                              `Reset ${cat.name} desktop banner to same as mobile`
                                            )
                                          }
                                          className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                                        >
                                          Reset Desktop to Same as Mobile
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <CategoryBannerVideoControls
                                  label={cat.name}
                                  videoUrl={bannerCfg.videoUrl}
                                  desktopVideoUrl={bannerCfg.desktopVideoUrl}
                                  hasImage={Boolean(
                                    (bannerCfg.imageUrl &&
                                      bannerCfg.imageUrl.trim()) ||
                                      (bannerCfg.desktopImageUrl &&
                                        bannerCfg.desktopImageUrl.trim())
                                  )}
                                  onChangeVideoUrl={(val) =>
                                    updateCategoryBanner(
                                      bKey,
                                      'women',
                                      cat.name,
                                      (prev) => ({
                                        ...prev,
                                        videoUrl: val,
                                        enabled: Boolean(
                                          val.trim() ||
                                            (prev.desktopVideoUrl &&
                                              prev.desktopVideoUrl.trim()) ||
                                            (prev.imageUrl &&
                                              prev.imageUrl.trim()) ||
                                            (prev.desktopImageUrl &&
                                              prev.desktopImageUrl.trim())
                                        ),
                                      })
                                    )
                                  }
                                  onUploadVideo={(url) =>
                                    updateCategoryBanner(
                                      bKey,
                                      'women',
                                      cat.name,
                                      (prev) => ({
                                        ...prev,
                                        videoUrl: url,
                                        enabled: true,
                                      }),
                                      `Uploaded new banner video for ${cat.name}`
                                    )
                                  }
                                  onRequestDeleteVideo={() =>
                                    setVideoPendingDelete({
                                      label: `${cat.name} In-Feed Banner Video`,
                                      description: `This will remove the video from ${cat.name} and permanently delete the video file from Cloudflare R2 storage.`,
                                      onConfirm: () =>
                                        updateCategoryBanner(
                                          bKey,
                                          'women',
                                          cat.name,
                                          (prev) => ({
                                            ...prev,
                                            videoUrl: '',
                                            enabled: Boolean(
                                              (prev.desktopVideoUrl &&
                                                prev.desktopVideoUrl.trim()) ||
                                                (prev.imageUrl &&
                                                  prev.imageUrl.trim()) ||
                                                (prev.desktopImageUrl &&
                                                  prev.desktopImageUrl.trim())
                                            ),
                                          }),
                                          `Deleted banner video from ${cat.name}`
                                        ),
                                    })
                                  }
                                  onChangeDesktopVideoUrl={(val) =>
                                    updateCategoryBanner(
                                      bKey,
                                      'women',
                                      cat.name,
                                      (prev) => ({
                                        ...prev,
                                        desktopVideoUrl: val,
                                        enabled: Boolean(
                                          val.trim() ||
                                            (prev.videoUrl &&
                                              prev.videoUrl.trim()) ||
                                            (prev.imageUrl &&
                                              prev.imageUrl.trim()) ||
                                            (prev.desktopImageUrl &&
                                              prev.desktopImageUrl.trim())
                                        ),
                                      })
                                    )
                                  }
                                  onUploadDesktopVideo={(url) =>
                                    updateCategoryBanner(
                                      bKey,
                                      'women',
                                      cat.name,
                                      (prev) => ({
                                        ...prev,
                                        desktopVideoUrl: url,
                                        enabled: true,
                                      }),
                                      `Uploaded desktop banner video for ${cat.name}`
                                    )
                                  }
                                  onRequestDeleteDesktopVideo={() =>
                                    setVideoPendingDelete({
                                      label: `${cat.name} Desktop Banner Video`,
                                      description: `This will remove the desktop video override from ${cat.name} and permanently delete the video file from Cloudflare R2 storage.`,
                                      onConfirm: () =>
                                        updateCategoryBanner(
                                          bKey,
                                          'women',
                                          cat.name,
                                          (prev) => ({
                                            ...prev,
                                            desktopVideoUrl: '',
                                            enabled: Boolean(
                                              (prev.videoUrl &&
                                                prev.videoUrl.trim()) ||
                                                (prev.imageUrl &&
                                                  prev.imageUrl.trim()) ||
                                                (prev.desktopImageUrl &&
                                                  prev.desktopImageUrl.trim())
                                            ),
                                          }),
                                          `Deleted desktop banner video from ${cat.name}`
                                        ),
                                    })
                                  }
                                />
                              </div>
                            </div>
                          </div>
                        );
                      }
                    )}

                    {/* Dedicated Women's New Arrivals Category In-Feed Banner Card */}
                    {(() => {
                      const bKey = getCategoryBannerKey('/new-arrivals', 'women');
                      const catDisplayName = 'New Arrivals (Women)';
                      const storedBanner = localSiteBanners.categoryBanners?.[bKey];
                      const bannerCfg =
                        storedBanner ||
                        buildDefaultCategoryBannerForCategory(
                          'collection',
                          catDisplayName,
                          bKey
                        );
                      const isBannerActive =
                        Boolean(bannerCfg.enabled) &&
                        Boolean(
                          (bannerCfg.imageUrl && bannerCfg.imageUrl.trim()) ||
                            (bannerCfg.desktopImageUrl &&
                              bannerCfg.desktopImageUrl.trim()) ||
                            (bannerCfg.videoUrl && bannerCfg.videoUrl.trim()) ||
                            (bannerCfg.desktopVideoUrl &&
                              bannerCfg.desktopVideoUrl.trim())
                        );

                      return (
                        <div
                          key={bKey}
                          data-testid="admin-banner-card-new-arrivals-women"
                          className="bg-[#18181C] border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                            <div className="space-y-1">
                              <div className="text-xs font-bold uppercase text-white flex flex-wrap items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-white text-zinc-950 font-mono-tabular text-[11px] font-extrabold">
                                  COLLECTION
                                </span>
                                <span>Women · {catDisplayName}</span>
                              </div>
                              <div className="text-[11px] text-zinc-400">
                                Banner appears between products in /new-arrivals/women (Women&apos;s New Arrivals)
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  updateCategoryBanner(
                                    bKey,
                                    'collection',
                                    catDisplayName,
                                    (prev) => {
                                      const nextEnabled = !isBannerActive;
                                      const fallbackDefault =
                                        buildDefaultCategoryBannerForCategory(
                                          'collection',
                                          catDisplayName,
                                          bKey
                                        );
                                      return {
                                        ...prev,
                                        enabled: nextEnabled,
                                        imageUrl:
                                          nextEnabled &&
                                          (!prev.imageUrl ||
                                            !prev.imageUrl.trim())
                                            ? fallbackDefault.imageUrl
                                            : prev.imageUrl,
                                      };
                                    },
                                    `${catDisplayName} Banner ${
                                      isBannerActive
                                        ? 'Removed/Hidden'
                                        : 'Added/Enabled'
                                    }`
                                  )
                                }
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer ${
                                  isBannerActive
                                    ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/70'
                                    : 'bg-zinc-900 text-zinc-400 border border-zinc-700'
                                }`}
                              >
                                {isBannerActive ? (
                                  <>
                                    <Eye className="w-3 h-3" />
                                    <span>Banner: ON</span>
                                  </>
                                ) : (
                                  <>
                                    <EyeOff className="w-3 h-3" />
                                    <span>Banner: OFF</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                            <div className="sm:col-span-4 aspect-[4/3] rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800 relative">
                              {isBannerActive ? (
                                <CategoryBannerMedia
                                  imageUrl={bannerCfg.imageUrl}
                                  desktopImageUrl={bannerCfg.desktopImageUrl}
                                  videoUrl={bannerCfg.videoUrl}
                                  desktopVideoUrl={bannerCfg.desktopVideoUrl}
                                  alt={`${catDisplayName} In-Feed Banner`}
                                  categoryName="Fur"
                                  lazyVideo={true}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[10px] text-zinc-500 uppercase tracking-wider text-center p-2">
                                  No Banner Active (Hidden on Website)
                                </div>
                              )}
                            </div>

                            <div className="sm:col-span-8 space-y-2.5">
                              <div className="flex flex-col gap-1.5">
                                <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                  In-Feed Banner Image URL for {catDisplayName} (Primary / Mobile &amp; Default)
                                </label>
                                <input
                                  type="text"
                                  value={bannerCfg.imageUrl}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    updateCategoryBanner(
                                      bKey,
                                      'collection',
                                      catDisplayName,
                                      (prev) => ({
                                        ...prev,
                                        imageUrl: val,
                                        enabled: Boolean(
                                          val.trim() ||
                                            (prev.desktopImageUrl &&
                                              prev.desktopImageUrl.trim()) ||
                                            (prev.videoUrl &&
                                              prev.videoUrl.trim()) ||
                                            (prev.desktopVideoUrl &&
                                              prev.desktopVideoUrl.trim())
                                        ),
                                      })
                                    );
                                  }}
                                  placeholder="https://... (Leave empty or click Delete Banner for no banner)"
                                  className="w-full px-2.5 py-1.5 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                                />
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                                  <span>Show after:</span>
                                  <select
                                    value={bannerCfg.insertAfterCount || 4}
                                    onChange={(e) =>
                                      updateCategoryBanner(
                                        bKey,
                                        'collection',
                                        catDisplayName,
                                        (prev) => ({
                                          ...prev,
                                          insertAfterCount: Number(
                                            e.target.value
                                          ),
                                        }),
                                        `Updated ${catDisplayName} banner position`
                                      )
                                    }
                                    className="px-2 py-1 bg-zinc-900 border border-zinc-700 rounded text-xs text-white"
                                  >
                                    <option value={2}>2 products</option>
                                    <option value={4}>4 products</option>
                                    <option value={6}>6 products</option>
                                    <option value={8}>8 products</option>
                                  </select>
                                </div>

                                <div className="flex items-center gap-2">
                                  <R2ImageUploadButton
                                    compact={true}
                                    ariaLabel={`Upload banner photo for ${catDisplayName}`}
                                    label={
                                      bannerCfg.imageUrl &&
                                      bannerCfg.imageUrl.trim()
                                        ? 'Replace Photo'
                                        : 'Upload Banner'
                                    }
                                    onUploaded={(url) =>
                                      updateCategoryBanner(
                                        bKey,
                                        'collection',
                                        catDisplayName,
                                        (prev) => ({
                                          ...prev,
                                          imageUrl: url,
                                          enabled: true,
                                        }),
                                        `Uploaded new banner for ${catDisplayName}`
                                      )
                                    }
                                  />
                                  {(isBannerActive ||
                                    bannerCfg.imageUrl ||
                                    bannerCfg.desktopImageUrl ||
                                    bannerCfg.videoUrl ||
                                    bannerCfg.desktopVideoUrl) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAdminConfirmAction({
                                          title: 'Are you sure you want to delete this banner?',
                                          description: `This will remove the ${catDisplayName} in-feed banner and permanently delete its uploaded media from storage.`,
                                          confirmLabel: 'Yes, Delete Banner',
                                          onConfirm: () =>
                                            updateCategoryBanner(
                                              bKey,
                                              'collection',
                                              catDisplayName,
                                              (prev) => ({
                                                ...prev,
                                                imageUrl: '',
                                                desktopImageUrl: '',
                                                videoUrl: '',
                                                desktopVideoUrl: '',
                                                enabled: false,
                                              }),
                                              `Removed banner from ${catDisplayName} — no banner will appear in this category`
                                            ),
                                        })
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-red-200 border border-red-800/70 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                                    >
                                      Delete Banner
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Optional Desktop Banner Override */}
                              <div className="pt-2 border-t border-zinc-800/80 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <label className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400">
                                    Optional Desktop Override (2560&times;1600 Wide Desktop Crop)
                                  </label>
                                  <span className="text-[9px] font-mono-tabular uppercase tracking-wider text-zinc-500">
                                    {bannerCfg.desktopImageUrl &&
                                    bannerCfg.desktopImageUrl.trim()
                                      ? 'Custom Desktop Active'
                                      : 'Using Mobile Banner'}
                                  </span>
                                </div>
                                <div className="flex flex-col gap-2">
                                  <input
                                    type="text"
                                    value={bannerCfg.desktopImageUrl || ''}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      updateCategoryBanner(
                                        bKey,
                                        'collection',
                                        catDisplayName,
                                        (prev) => ({
                                          ...prev,
                                          desktopImageUrl: val,
                                          enabled: Boolean(
                                            val.trim() ||
                                              (prev.imageUrl &&
                                                prev.imageUrl.trim()) ||
                                              (prev.videoUrl &&
                                                prev.videoUrl.trim()) ||
                                              (prev.desktopVideoUrl &&
                                                prev.desktopVideoUrl.trim())
                                          ),
                                        })
                                      );
                                    }}
                                    placeholder="Optional Desktop Banner URL (falls back to Mobile if empty)"
                                    className="w-full px-2.5 py-1.5 text-xs bg-zinc-900/80 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                                  />
                                  <div className="flex flex-wrap items-center gap-2">
                                    <R2ImageUploadButton
                                      compact={true}
                                      ariaLabel={`Upload desktop banner photo for ${catDisplayName}`}
                                      label="Upload Desktop Version (Optional)"
                                      compressionOptions={
                                        DESKTOP_BANNER_COMPRESSION_OPTIONS
                                      }
                                      onUploaded={(url) =>
                                        updateCategoryBanner(
                                          bKey,
                                          'collection',
                                          catDisplayName,
                                          (prev) => ({
                                            ...prev,
                                            desktopImageUrl: url,
                                            enabled: true,
                                          }),
                                          `Uploaded desktop banner override for ${catDisplayName}`
                                        )
                                      }
                                    />
                                    {Boolean(
                                      bannerCfg.desktopImageUrl &&
                                        bannerCfg.desktopImageUrl.trim()
                                    ) && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateCategoryBanner(
                                            bKey,
                                            'collection',
                                            catDisplayName,
                                            (prev) => ({
                                              ...prev,
                                              desktopImageUrl: '',
                                            }),
                                            `Reset ${catDisplayName} desktop banner to same as mobile`
                                          )
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                                      >
                                        Reset Desktop to Same as Mobile
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <CategoryBannerVideoControls
                                label={catDisplayName}
                                videoUrl={bannerCfg.videoUrl}
                                desktopVideoUrl={bannerCfg.desktopVideoUrl}
                                hasImage={Boolean(
                                  (bannerCfg.imageUrl &&
                                    bannerCfg.imageUrl.trim()) ||
                                    (bannerCfg.desktopImageUrl &&
                                      bannerCfg.desktopImageUrl.trim())
                                )}
                                onChangeVideoUrl={(val) =>
                                  updateCategoryBanner(
                                    bKey,
                                    'collection',
                                    catDisplayName,
                                    (prev) => ({
                                      ...prev,
                                      videoUrl: val,
                                      enabled: Boolean(
                                        val.trim() ||
                                          (prev.desktopVideoUrl &&
                                            prev.desktopVideoUrl.trim()) ||
                                          (prev.imageUrl &&
                                            prev.imageUrl.trim()) ||
                                          (prev.desktopImageUrl &&
                                            prev.desktopImageUrl.trim())
                                      ),
                                    })
                                  )
                                }
                                onUploadVideo={(url) =>
                                  updateCategoryBanner(
                                    bKey,
                                    'collection',
                                    catDisplayName,
                                    (prev) => ({
                                      ...prev,
                                      videoUrl: url,
                                      enabled: true,
                                    }),
                                    `Uploaded new banner video for ${catDisplayName}`
                                  )
                                }
                                onRequestDeleteVideo={() =>
                                  setVideoPendingDelete({
                                    label: `${catDisplayName} In-Feed Banner Video`,
                                    description: `This will remove the video from ${catDisplayName} and permanently delete the video file from Cloudflare R2 storage.`,
                                    onConfirm: () =>
                                      updateCategoryBanner(
                                        bKey,
                                        'collection',
                                        catDisplayName,
                                        (prev) => ({
                                          ...prev,
                                          videoUrl: '',
                                          enabled: Boolean(
                                            (prev.desktopVideoUrl &&
                                              prev.desktopVideoUrl.trim()) ||
                                              (prev.imageUrl &&
                                                prev.imageUrl.trim()) ||
                                              (prev.desktopImageUrl &&
                                                prev.desktopImageUrl.trim())
                                          ),
                                        }),
                                        `Deleted banner video from ${catDisplayName}`
                                      ),
                                  })
                                }
                                onChangeDesktopVideoUrl={(val) =>
                                  updateCategoryBanner(
                                    bKey,
                                    'collection',
                                    catDisplayName,
                                    (prev) => ({
                                      ...prev,
                                      desktopVideoUrl: val,
                                      enabled: Boolean(
                                        val.trim() ||
                                          (prev.videoUrl &&
                                            prev.videoUrl.trim()) ||
                                          (prev.imageUrl &&
                                            prev.imageUrl.trim()) ||
                                          (prev.desktopImageUrl &&
                                            prev.desktopImageUrl.trim())
                                      ),
                                    })
                                  )
                                }
                                onUploadDesktopVideo={(url) =>
                                  updateCategoryBanner(
                                    bKey,
                                    'collection',
                                    catDisplayName,
                                    (prev) => ({
                                      ...prev,
                                      desktopVideoUrl: url,
                                      enabled: true,
                                    }),
                                    `Uploaded desktop banner video for ${catDisplayName}`
                                  )
                                }
                                onRequestDeleteDesktopVideo={() =>
                                  setVideoPendingDelete({
                                    label: `${catDisplayName} Desktop Banner Video`,
                                    description: `This will remove the desktop video override from ${catDisplayName} and permanently delete the video file from Cloudflare R2 storage.`,
                                    onConfirm: () =>
                                      updateCategoryBanner(
                                        bKey,
                                        'collection',
                                        catDisplayName,
                                        (prev) => ({
                                          ...prev,
                                          desktopVideoUrl: '',
                                          enabled: Boolean(
                                            (prev.videoUrl &&
                                              prev.videoUrl.trim()) ||
                                              (prev.imageUrl &&
                                                prev.imageUrl.trim()) ||
                                              (prev.desktopImageUrl &&
                                                prev.desktopImageUrl.trim())
                                          ),
                                        }),
                                        `Deleted desktop banner video from ${catDisplayName}`
                                      ),
                                  })
                                }
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Dedicated Gifts (Bags & Belts) Category In-Feed Banner Card */}
                    {(() => {
                      const bKey = getCategoryBannerKey('/gifts', 'all');
                      const catDisplayName = 'Gifts (Bags & Belts)';
                      const storedBanner = localSiteBanners.categoryBanners?.[bKey];
                      const bannerCfg =
                        storedBanner ||
                        buildDefaultCategoryBannerForCategory(
                          'collection',
                          catDisplayName,
                          bKey
                        );
                      const isBannerActive =
                        Boolean(bannerCfg.enabled) &&
                        Boolean(
                          (bannerCfg.imageUrl && bannerCfg.imageUrl.trim()) ||
                            (bannerCfg.desktopImageUrl &&
                              bannerCfg.desktopImageUrl.trim()) ||
                            (bannerCfg.videoUrl && bannerCfg.videoUrl.trim()) ||
                            (bannerCfg.desktopVideoUrl &&
                              bannerCfg.desktopVideoUrl.trim())
                        );

                      return (
                        <div
                          key={bKey}
                          data-testid="admin-banner-card-gifts"
                          className="bg-[#18181C] border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                            <div className="space-y-1">
                              <div className="text-xs font-bold uppercase text-white flex flex-wrap items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-white text-zinc-950 font-mono-tabular text-[11px] font-extrabold">
                                  COLLECTION
                                </span>
                                <span>Women · {catDisplayName}</span>
                              </div>
                              <div className="text-[11px] text-zinc-400">
                                Banner appears between products in /gifts · Tag:{' '}
                                <code className="text-zinc-200">
                                  WOMEN · GIFTS
                                </code>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  updateCategoryBanner(
                                    bKey,
                                    'collection',
                                    catDisplayName,
                                    (prev) => {
                                      const nextEnabled = !isBannerActive;
                                      const fallbackDefault =
                                        buildDefaultCategoryBannerForCategory(
                                          'collection',
                                          catDisplayName,
                                          bKey
                                        );
                                      return {
                                        ...prev,
                                        enabled: nextEnabled,
                                        imageUrl:
                                          nextEnabled &&
                                          (!prev.imageUrl ||
                                            !prev.imageUrl.trim())
                                            ? fallbackDefault.imageUrl
                                            : prev.imageUrl,
                                      };
                                    },
                                    `${catDisplayName} Banner ${
                                      isBannerActive
                                        ? 'Turned OFF (Hidden)'
                                        : 'Turned ON (Active)'
                                    }`
                                  )
                                }
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer ${
                                  isBannerActive
                                    ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/70'
                                    : 'bg-zinc-900 text-zinc-400 border border-zinc-700'
                                }`}
                              >
                                {isBannerActive ? (
                                  <>
                                    <Eye className="w-3 h-3" />
                                    <span>Banner: ON</span>
                                  </>
                                ) : (
                                  <>
                                    <EyeOff className="w-3 h-3" />
                                    <span>Banner: OFF</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                            <div className="sm:col-span-4 aspect-[4/3] rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800 relative">
                              {isBannerActive ? (
                                <CategoryBannerMedia
                                  imageUrl={bannerCfg.imageUrl}
                                  desktopImageUrl={bannerCfg.desktopImageUrl}
                                  videoUrl={bannerCfg.videoUrl}
                                  desktopVideoUrl={bannerCfg.desktopVideoUrl}
                                  alt={`${catDisplayName} In-Feed Banner`}
                                  categoryName="Bags"
                                  lazyVideo={true}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[10px] text-zinc-500 uppercase tracking-wider text-center p-2">
                                  No Banner Active (Hidden on Website)
                                </div>
                              )}
                            </div>

                            <div className="sm:col-span-8 space-y-2.5">
                              <div className="flex flex-col gap-1.5">
                                <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                  In-Feed Banner Image URL for {catDisplayName} (Primary / Mobile &amp; Default)
                                </label>
                                <input
                                  type="text"
                                  value={bannerCfg.imageUrl}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    updateCategoryBanner(
                                      bKey,
                                      'collection',
                                      catDisplayName,
                                      (prev) => ({
                                        ...prev,
                                        imageUrl: val,
                                        enabled: Boolean(
                                          val.trim() ||
                                            (prev.desktopImageUrl &&
                                              prev.desktopImageUrl.trim()) ||
                                            (prev.videoUrl &&
                                              prev.videoUrl.trim()) ||
                                            (prev.desktopVideoUrl &&
                                              prev.desktopVideoUrl.trim())
                                        ),
                                      })
                                    );
                                  }}
                                  placeholder="https://... (Leave empty or click Delete Banner for no banner)"
                                  className="w-full px-2.5 py-1.5 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                                />
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                                  <span>Show after:</span>
                                  <select
                                    value={bannerCfg.insertAfterCount || 4}
                                    onChange={(e) =>
                                      updateCategoryBanner(
                                        bKey,
                                        'collection',
                                        catDisplayName,
                                        (prev) => ({
                                          ...prev,
                                          insertAfterCount: Number(
                                            e.target.value
                                          ),
                                        }),
                                        `Updated ${catDisplayName} banner position`
                                      )
                                    }
                                    className="px-2 py-1 bg-zinc-900 border border-zinc-700 rounded text-xs text-white"
                                  >
                                    <option value={2}>2 products</option>
                                    <option value={4}>4 products</option>
                                    <option value={6}>6 products</option>
                                    <option value={8}>8 products</option>
                                  </select>
                                </div>

                                <div className="flex items-center gap-2">
                                  <R2ImageUploadButton
                                    compact={true}
                                    ariaLabel={`Upload banner photo for ${catDisplayName}`}
                                    label={
                                      bannerCfg.imageUrl &&
                                      bannerCfg.imageUrl.trim()
                                        ? 'Replace Photo'
                                        : 'Upload Banner'
                                    }
                                    onUploaded={(url) =>
                                      updateCategoryBanner(
                                        bKey,
                                        'collection',
                                        catDisplayName,
                                        (prev) => ({
                                          ...prev,
                                          imageUrl: url,
                                          enabled: true,
                                        }),
                                        `Uploaded new banner for ${catDisplayName}`
                                      )
                                    }
                                  />
                                  {(isBannerActive ||
                                    bannerCfg.imageUrl ||
                                    bannerCfg.desktopImageUrl ||
                                    bannerCfg.videoUrl ||
                                    bannerCfg.desktopVideoUrl) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAdminConfirmAction({
                                          title: 'Are you sure you want to delete this banner?',
                                          description: `This will remove the ${catDisplayName} in-feed banner and permanently delete its uploaded media from storage.`,
                                          confirmLabel: 'Yes, Delete Banner',
                                          onConfirm: () =>
                                            updateCategoryBanner(
                                              bKey,
                                              'collection',
                                              catDisplayName,
                                              (prev) => ({
                                                ...prev,
                                                imageUrl: '',
                                                desktopImageUrl: '',
                                                videoUrl: '',
                                                desktopVideoUrl: '',
                                                enabled: false,
                                              }),
                                              `Removed banner from ${catDisplayName} — no banner will appear in this category`
                                            ),
                                        })
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-red-200 border border-red-800/70 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                                    >
                                      Delete Banner
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Optional Desktop Banner Override */}
                              <div className="pt-2 border-t border-zinc-800/80 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <label className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400">
                                    Optional Desktop Override (2560&times;1600 Wide Desktop Crop)
                                  </label>
                                  <span className="text-[9px] font-mono-tabular uppercase tracking-wider text-zinc-500">
                                    {bannerCfg.desktopImageUrl &&
                                    bannerCfg.desktopImageUrl.trim()
                                      ? 'Custom Desktop Active'
                                      : 'Using Mobile Banner'}
                                  </span>
                                </div>
                                <div className="flex flex-col gap-2">
                                  <input
                                    type="text"
                                    value={bannerCfg.desktopImageUrl || ''}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      updateCategoryBanner(
                                        bKey,
                                        'collection',
                                        catDisplayName,
                                        (prev) => ({
                                          ...prev,
                                          desktopImageUrl: val,
                                          enabled: Boolean(
                                            val.trim() ||
                                              (prev.imageUrl &&
                                                prev.imageUrl.trim()) ||
                                              (prev.videoUrl &&
                                                prev.videoUrl.trim()) ||
                                              (prev.desktopVideoUrl &&
                                                prev.desktopVideoUrl.trim())
                                          ),
                                        })
                                      );
                                    }}
                                    placeholder="Optional Desktop Banner URL (falls back to Mobile if empty)"
                                    className="w-full px-2.5 py-1.5 text-xs bg-zinc-900/80 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                                  />
                                  <div className="flex flex-wrap items-center gap-2">
                                    <R2ImageUploadButton
                                      compact={true}
                                      ariaLabel={`Upload desktop banner photo for ${catDisplayName}`}
                                      label="Upload Desktop Version (Optional)"
                                      compressionOptions={
                                        DESKTOP_BANNER_COMPRESSION_OPTIONS
                                      }
                                      onUploaded={(url) =>
                                        updateCategoryBanner(
                                          bKey,
                                          'collection',
                                          catDisplayName,
                                          (prev) => ({
                                            ...prev,
                                            desktopImageUrl: url,
                                            enabled: true,
                                          }),
                                          `Uploaded desktop banner override for ${catDisplayName}`
                                        )
                                      }
                                    />
                                    {Boolean(
                                      bannerCfg.desktopImageUrl &&
                                        bannerCfg.desktopImageUrl.trim()
                                    ) && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateCategoryBanner(
                                            bKey,
                                            'collection',
                                            catDisplayName,
                                            (prev) => ({
                                              ...prev,
                                              desktopImageUrl: '',
                                            }),
                                            `Reset ${catDisplayName} desktop banner to same as mobile`
                                          )
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                                      >
                                        Reset Desktop to Same as Mobile
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <CategoryBannerVideoControls
                                label={catDisplayName}
                                videoUrl={bannerCfg.videoUrl}
                                desktopVideoUrl={bannerCfg.desktopVideoUrl}
                                hasImage={Boolean(
                                  (bannerCfg.imageUrl &&
                                    bannerCfg.imageUrl.trim()) ||
                                    (bannerCfg.desktopImageUrl &&
                                      bannerCfg.desktopImageUrl.trim())
                                )}
                                onChangeVideoUrl={(val) =>
                                  updateCategoryBanner(
                                    bKey,
                                    'collection',
                                    catDisplayName,
                                    (prev) => ({
                                      ...prev,
                                      videoUrl: val,
                                      enabled: Boolean(
                                        val.trim() ||
                                          (prev.desktopVideoUrl &&
                                            prev.desktopVideoUrl.trim()) ||
                                          (prev.imageUrl &&
                                            prev.imageUrl.trim()) ||
                                          (prev.desktopImageUrl &&
                                            prev.desktopImageUrl.trim())
                                      ),
                                    })
                                  )
                                }
                                onUploadVideo={(url) =>
                                  updateCategoryBanner(
                                    bKey,
                                    'collection',
                                    catDisplayName,
                                    (prev) => ({
                                      ...prev,
                                      videoUrl: url,
                                      enabled: true,
                                    }),
                                    `Uploaded new banner video for ${catDisplayName}`
                                  )
                                }
                                onRequestDeleteVideo={() =>
                                  setVideoPendingDelete({
                                    label: `${catDisplayName} In-Feed Banner Video`,
                                    description: `This will remove the video from ${catDisplayName} and permanently delete the video file from Cloudflare R2 storage.`,
                                    onConfirm: () =>
                                      updateCategoryBanner(
                                        bKey,
                                        'collection',
                                        catDisplayName,
                                        (prev) => ({
                                          ...prev,
                                          videoUrl: '',
                                          enabled: Boolean(
                                            (prev.desktopVideoUrl &&
                                              prev.desktopVideoUrl.trim()) ||
                                              (prev.imageUrl &&
                                                prev.imageUrl.trim()) ||
                                              (prev.desktopImageUrl &&
                                                prev.desktopImageUrl.trim())
                                          ),
                                        }),
                                        `Deleted banner video from ${catDisplayName}`
                                      ),
                                  })
                                }
                                onChangeDesktopVideoUrl={(val) =>
                                  updateCategoryBanner(
                                    bKey,
                                    'collection',
                                    catDisplayName,
                                    (prev) => ({
                                      ...prev,
                                      desktopVideoUrl: val,
                                      enabled: Boolean(
                                        val.trim() ||
                                          (prev.videoUrl &&
                                            prev.videoUrl.trim()) ||
                                          (prev.imageUrl &&
                                            prev.imageUrl.trim()) ||
                                          (prev.desktopImageUrl &&
                                            prev.desktopImageUrl.trim())
                                      ),
                                    })
                                  )
                                }
                                onUploadDesktopVideo={(url) =>
                                  updateCategoryBanner(
                                    bKey,
                                    'collection',
                                    catDisplayName,
                                    (prev) => ({
                                      ...prev,
                                      desktopVideoUrl: url,
                                      enabled: true,
                                    }),
                                    `Uploaded desktop banner video for ${catDisplayName}`
                                  )
                                }
                                onRequestDeleteDesktopVideo={() =>
                                  setVideoPendingDelete({
                                    label: `${catDisplayName} Desktop Banner Video`,
                                    description: `This will remove the desktop video override from ${catDisplayName} and permanently delete the video file from Cloudflare R2 storage.`,
                                    onConfirm: () =>
                                      updateCategoryBanner(
                                        bKey,
                                        'collection',
                                        catDisplayName,
                                        (prev) => ({
                                          ...prev,
                                          desktopVideoUrl: '',
                                          enabled: Boolean(
                                            (prev.videoUrl &&
                                              prev.videoUrl.trim()) ||
                                              (prev.imageUrl &&
                                                prev.imageUrl.trim()) ||
                                              (prev.desktopImageUrl &&
                                                prev.desktopImageUrl.trim())
                                          ),
                                        }),
                                        `Deleted desktop banner video from ${catDisplayName}`
                                      ),
                                  })
                                }
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* DEPARTMENT 2: KIDS CATEGORIES & IN-FEED BANNERS */}
              {(categoryAdminDeptView === 'all' ||
                categoryAdminDeptView === 'kids') && (
                <div className="space-y-4 pt-4 border-t border-zinc-800">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider">
                        2. Kids Categories &amp; In-Feed Banners (
                        {getCategoriesByDepartment(categories, 'kids').length})
                      </h2>
                      <p className="text-[11px] text-zinc-400">
                        Displayed in this exact numbered order on the Kids
                        navigation bar and category pages.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {onRenumberDepartmentCategories && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onRenumberDepartmentCategories('kids');
                            setCatOrderDrafts({});
                            setCatFeedback(
                              '✓ Cleanly re-numbered Kids categories sequentially (1, 2, 3...).'
                            );
                          }}
                          className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                        >
                          Clean Numbering (1, 2, 3...)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setNewCatDept('kids');
                          const nextNum =
                            getCategoriesByDepartment(categories, 'kids')
                              .length + 1;
                          setNewCatOrderInput(String(nextNum));
                          setIsAddCategoryModalOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 text-[11px] font-bold uppercase tracking-wider cursor-pointer flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Kids Category</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {getCategoriesByDepartment(categories, 'kids').map(
                      (cat, idx, deptArr) => {
                        const bKey = getCategoryBannerKey('kids', cat.name);
                        const storedBanner =
                          localSiteBanners.categoryBanners?.[bKey];
                        const bannerCfg =
                          storedBanner ||
                          buildDefaultCategoryBannerForCategory(
                            'kids',
                            cat.name,
                            bKey
                          );
                        const isBannerActive =
                          Boolean(bannerCfg.enabled) &&
                          Boolean(
                            (bannerCfg.imageUrl && bannerCfg.imageUrl.trim()) ||
                              (bannerCfg.desktopImageUrl &&
                                bannerCfg.desktopImageUrl.trim()) ||
                              (bannerCfg.videoUrl && bannerCfg.videoUrl.trim()) ||
                              (bannerCfg.desktopVideoUrl &&
                                bannerCfg.desktopVideoUrl.trim())
                          );
                        const currentOrderNum = cat.sortOrder ?? idx + 1;
                        const draftVal =
                          catOrderDrafts[cat.id] !== undefined
                            ? catOrderDrafts[cat.id]
                            : String(currentOrderNum);

                        const isCategoryLive = cat.active !== false;

                        return (
                          <div
                            key={cat.id}
                            className={`bg-[#18181C] border rounded-2xl p-4 sm:p-5 space-y-4 transition-opacity ${
                              isCategoryLive
                                ? 'border-zinc-800'
                                : 'border-amber-800/70 opacity-85'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                              <div className="space-y-1">
                                <div className="text-xs font-bold uppercase text-white flex flex-wrap items-center gap-2">
                                  <span className="px-2 py-0.5 rounded bg-white text-zinc-950 font-mono-tabular text-[11px] font-extrabold">
                                    #{idx + 1}
                                  </span>
                                  <span>Kids · {cat.name}</span>
                                  {!isCategoryLive && (
                                    <span className="px-2 py-0.5 rounded bg-amber-950/90 text-amber-300 border border-amber-700/70 text-[9.5px] font-bold uppercase tracking-wider">
                                      Hidden on Website
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCategory(cat);
                                      setEditCatName(cat.name);
                                      setEditCatDesc(cat.description || '');
                                      setEditCatSizeGuides(
                                        cat.sizeGuides ||
                                          inferDefaultSizeGuidesForCategory(cat.name)
                                      );
                                      setEditCatOrderInput(
                                        String(currentOrderNum)
                                      );
                                    }}
                                    aria-label={`Edit category section name ${cat.name}`}
                                    title="Edit Category Name & Order"
                                    className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Pencil className="w-2.5 h-2.5" />
                                    <span>Rename</span>
                                  </button>
                                </div>
                                <div className="text-[11px] text-zinc-400">
                                  Banner appears between products in /kids (
                                  {cat.name}) · Tag:{' '}
                                  <code className="text-zinc-200">
                                    KIDS · {cat.name.toUpperCase()}
                                  </code>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {onToggleCategoryActive && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const nextActive = !isCategoryLive;
                                      await onToggleCategoryActive(
                                        cat.id,
                                        nextActive
                                      );
                                      setCatFeedback(
                                        nextActive
                                          ? `✓ Turned ON "${cat.name}" category — now live on the website.`
                                          : `✓ Turned OFF "${cat.name}" category — hidden from the website until turned back ON.`
                                      );
                                    }}
                                    title={
                                      isCategoryLive
                                        ? 'Turn OFF this category on the website (keeps all products safe in Admin)'
                                        : 'Turn ON this category on the website'
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer ${
                                      isCategoryLive
                                        ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/70'
                                        : 'bg-amber-950/80 text-amber-300 border border-amber-700/70'
                                    }`}
                                  >
                                    {isCategoryLive ? (
                                      <>
                                        <Eye className="w-3 h-3" />
                                        <span>Category: ON</span>
                                      </>
                                    ) : (
                                      <>
                                        <EyeOff className="w-3 h-3" />
                                        <span>Category: OFF</span>
                                      </>
                                    )}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCategoryBanner(
                                      bKey,
                                      'kids',
                                      cat.name,
                                      (prev) => {
                                        const nextEnabled = !isBannerActive;
                                        const fallbackDefault =
                                          buildDefaultCategoryBannerForCategory(
                                            'kids',
                                            cat.name,
                                            bKey
                                          );
                                        return {
                                          ...prev,
                                          enabled: nextEnabled,
                                          imageUrl:
                                            nextEnabled &&
                                            (!prev.imageUrl ||
                                              !prev.imageUrl.trim())
                                              ? fallbackDefault.imageUrl
                                              : prev.imageUrl,
                                        };
                                      },
                                      `${cat.name} Banner ${
                                        isBannerActive
                                          ? 'Turned OFF (Hidden)'
                                          : 'Turned ON (Active)'
                                      }`
                                    )
                                  }
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer ${
                                    isBannerActive
                                      ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/70'
                                      : 'bg-zinc-900 text-zinc-400 border border-zinc-700'
                                  }`}
                                >
                                  {isBannerActive ? (
                                    <>
                                      <Eye className="w-3 h-3" />
                                      <span>Banner: ON</span>
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="w-3 h-3" />
                                      <span>Banner: OFF</span>
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setCategoryPendingDelete(cat)}
                                  aria-label={`Delete category ${cat.name}`}
                                  title="Delete Category"
                                  className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 border border-zinc-800 hover:border-red-800 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* ORDER NUMBER INPUT (Supports Decimals e.g. 1.5, 2.5) + QUICK MOVE UP / DOWN BUTTONS */}
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-900/90 border border-zinc-800 rounded-xl px-3 py-2">
                              <div className="flex items-center gap-2">
                                <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                                  Order # (or 1.5, 2.5):
                                </label>
                                <input
                                  type="number"
                                  step="any"
                                  min="0.1"
                                  value={draftVal}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    setCatOrderDrafts((prev) => ({
                                      ...prev,
                                      [cat.id]: raw,
                                    }));
                                  }}
                                  onBlur={async () => {
                                    const parsed = Number(draftVal);
                                    if (
                                      draftVal.trim() !== '' &&
                                      Number.isFinite(parsed) &&
                                      parsed > 0 &&
                                      onUpdateCategorySortOrder
                                    ) {
                                      await onUpdateCategorySortOrder(
                                        cat.id,
                                        parsed
                                      );
                                      setCatFeedback(
                                        `✓ Set "${cat.name}" display order to #${parsed}`
                                      );
                                    }
                                  }}
                                  onKeyDown={async (e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      const parsed = Number(draftVal);
                                      if (
                                        draftVal.trim() !== '' &&
                                        Number.isFinite(parsed) &&
                                        parsed > 0 &&
                                        onUpdateCategorySortOrder
                                      ) {
                                        await onUpdateCategorySortOrder(
                                          cat.id,
                                          parsed
                                        );
                                        setCatFeedback(
                                          `✓ Set "${cat.name}" display order to #${parsed}`
                                        );
                                      }
                                    }
                                  }}
                                  className="w-18 px-2 py-1 text-xs font-mono-tabular font-bold bg-zinc-950 border border-zinc-700 rounded text-white focus:border-white focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const parsed = Number(draftVal);
                                    if (
                                      draftVal.trim() !== '' &&
                                      Number.isFinite(parsed) &&
                                      parsed > 0 &&
                                      onUpdateCategorySortOrder
                                    ) {
                                      await onUpdateCategorySortOrder(
                                        cat.id,
                                        parsed
                                      );
                                      setCatFeedback(
                                        `✓ Set "${cat.name}" display order to #${parsed}`
                                      );
                                    }
                                  }}
                                  className="px-2 py-1 rounded bg-white text-zinc-950 text-[10px] font-bold uppercase tracking-wider hover:bg-zinc-200 cursor-pointer"
                                >
                                  Set #
                                </button>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] text-zinc-400 uppercase tracking-wider mr-1">
                                  Quick Move:
                                </span>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={async () => {
                                    if (onMoveCategoryOrder) {
                                      await onMoveCategoryOrder(
                                        'kids',
                                        cat.id,
                                        'up'
                                      );
                                      setCatOrderDrafts({});
                                      setCatFeedback(
                                        `✓ Moved "${cat.name}" up to #${idx}`
                                      );
                                    }
                                  }}
                                  title="Move category earlier in website order"
                                  className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-35 text-white text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                  <span>Up</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === deptArr.length - 1}
                                  onClick={async () => {
                                    if (onMoveCategoryOrder) {
                                      await onMoveCategoryOrder(
                                        'kids',
                                        cat.id,
                                        'down'
                                      );
                                      setCatOrderDrafts({});
                                      setCatFeedback(
                                        `✓ Moved "${cat.name}" down to #${idx + 2}`
                                      );
                                    }
                                  }}
                                  title="Move category later in website order"
                                  className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-35 text-white text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                  <span>Down</span>
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                              <div className="sm:col-span-4 aspect-[4/3] rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800 relative">
                                {isBannerActive ? (
                                  <CategoryBannerMedia
                                    imageUrl={bannerCfg.imageUrl}
                                    desktopImageUrl={bannerCfg.desktopImageUrl}
                                    videoUrl={bannerCfg.videoUrl}
                                    desktopVideoUrl={bannerCfg.desktopVideoUrl}
                                    alt={`${cat.name} In-Feed Banner`}
                                    categoryName={cat.name}
                                    lazyVideo={true}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-[10px] text-zinc-500 uppercase tracking-wider text-center p-2">
                                    No Banner Active (Hidden on Website)
                                  </div>
                                )}
                              </div>

                              <div className="sm:col-span-8 space-y-2.5">
                                <div className="flex flex-col gap-1.5">
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                    In-Feed Banner Image URL for {cat.name} (Primary / Mobile &amp; Default)
                                  </label>
                                  <input
                                    type="text"
                                    value={bannerCfg.imageUrl}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      updateCategoryBanner(
                                        bKey,
                                        'kids',
                                        cat.name,
                                        (prev) => ({
                                          ...prev,
                                          imageUrl: val,
                                          enabled: Boolean(
                                            val.trim() ||
                                              (prev.desktopImageUrl &&
                                                prev.desktopImageUrl.trim()) ||
                                              (prev.videoUrl &&
                                                prev.videoUrl.trim()) ||
                                              (prev.desktopVideoUrl &&
                                                prev.desktopVideoUrl.trim())
                                          ),
                                        })
                                      );
                                    }}
                                    placeholder="https://... (Leave empty or click Delete Banner for no banner)"
                                    className="w-full px-2.5 py-1.5 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                                  />
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                                    <span>Show after:</span>
                                    <select
                                      value={bannerCfg.insertAfterCount || 4}
                                      onChange={(e) =>
                                        updateCategoryBanner(
                                          bKey,
                                          'kids',
                                          cat.name,
                                          (prev) => ({
                                            ...prev,
                                            insertAfterCount: Number(
                                              e.target.value
                                            ),
                                          }),
                                          `Updated ${cat.name} banner position`
                                        )
                                      }
                                      className="px-2 py-1 bg-zinc-900 border border-zinc-700 rounded text-xs text-white"
                                    >
                                      <option value={2}>2 products</option>
                                      <option value={4}>4 products</option>
                                      <option value={6}>6 products</option>
                                      <option value={8}>8 products</option>
                                    </select>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <R2ImageUploadButton
                                      compact={true}
                                      ariaLabel={`Upload banner photo for ${cat.name}`}
                                      label={
                                        bannerCfg.imageUrl &&
                                        bannerCfg.imageUrl.trim()
                                          ? 'Replace Photo'
                                          : 'Upload Banner'
                                      }
                                      onUploaded={(url) =>
                                        updateCategoryBanner(
                                          bKey,
                                          'kids',
                                          cat.name,
                                          (prev) => ({
                                            ...prev,
                                            imageUrl: url,
                                            enabled: true,
                                          }),
                                          `Uploaded new banner for ${cat.name}`
                                        )
                                      }
                                    />
                                    {(isBannerActive ||
                                      bannerCfg.imageUrl ||
                                      bannerCfg.desktopImageUrl ||
                                      bannerCfg.videoUrl ||
                                      bannerCfg.desktopVideoUrl) && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setAdminConfirmAction({
                                            title: 'Are you sure you want to delete this banner?',
                                            description: `This will remove the ${cat.name} in-feed banner and permanently delete its uploaded media from storage.`,
                                            confirmLabel: 'Yes, Delete Banner',
                                            onConfirm: () =>
                                              updateCategoryBanner(
                                                bKey,
                                                'kids',
                                                cat.name,
                                                (prev) => ({
                                                  ...prev,
                                                  imageUrl: '',
                                                  desktopImageUrl: '',
                                                  videoUrl: '',
                                                  desktopVideoUrl: '',
                                                  enabled: false,
                                                }),
                                                `Removed banner from ${cat.name} — no banner will appear in this category`
                                              ),
                                          })
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-red-200 border border-red-800/70 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                                      >
                                        Delete Banner
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* Optional Desktop Banner Override */}
                                <div className="pt-2 border-t border-zinc-800/80 space-y-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400">
                                      Optional Desktop Override (2560&times;1600 Wide Desktop Crop)
                                    </label>
                                    <span className="text-[9px] font-mono-tabular uppercase tracking-wider text-zinc-500">
                                      {bannerCfg.desktopImageUrl &&
                                      bannerCfg.desktopImageUrl.trim()
                                        ? 'Custom Desktop Active'
                                        : 'Using Mobile Banner'}
                                    </span>
                                  </div>
                                  <div className="flex flex-col gap-2">
                                    <input
                                      type="text"
                                      value={bannerCfg.desktopImageUrl || ''}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        updateCategoryBanner(
                                          bKey,
                                          'kids',
                                          cat.name,
                                          (prev) => ({
                                            ...prev,
                                            desktopImageUrl: val,
                                            enabled: Boolean(
                                              val.trim() ||
                                                (prev.imageUrl &&
                                                  prev.imageUrl.trim()) ||
                                                (prev.videoUrl &&
                                                  prev.videoUrl.trim()) ||
                                                (prev.desktopVideoUrl &&
                                                  prev.desktopVideoUrl.trim())
                                            ),
                                          })
                                        );
                                      }}
                                      placeholder="Optional Desktop Banner URL (falls back to Mobile if empty)"
                                      className="w-full px-2.5 py-1.5 text-xs bg-zinc-900/80 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                                    />
                                    <div className="flex flex-wrap items-center gap-2">
                                      <R2ImageUploadButton
                                        compact={true}
                                        ariaLabel={`Upload desktop banner photo for ${cat.name}`}
                                        label="Upload Desktop Version (Optional)"
                                        compressionOptions={
                                          DESKTOP_BANNER_COMPRESSION_OPTIONS
                                        }
                                        onUploaded={(url) =>
                                          updateCategoryBanner(
                                            bKey,
                                            'kids',
                                            cat.name,
                                            (prev) => ({
                                              ...prev,
                                              desktopImageUrl: url,
                                              enabled: true,
                                            }),
                                            `Uploaded desktop banner override for ${cat.name}`
                                          )
                                        }
                                      />
                                      {Boolean(
                                        bannerCfg.desktopImageUrl &&
                                          bannerCfg.desktopImageUrl.trim()
                                      ) && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateCategoryBanner(
                                              bKey,
                                              'kids',
                                              cat.name,
                                              (prev) => ({
                                                ...prev,
                                                desktopImageUrl: '',
                                              }),
                                              `Reset ${cat.name} desktop banner to same as mobile`
                                            )
                                          }
                                          className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                                        >
                                          Reset Desktop to Same as Mobile
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <CategoryBannerVideoControls
                                  label={cat.name}
                                  videoUrl={bannerCfg.videoUrl}
                                  desktopVideoUrl={bannerCfg.desktopVideoUrl}
                                  hasImage={Boolean(
                                    (bannerCfg.imageUrl &&
                                      bannerCfg.imageUrl.trim()) ||
                                      (bannerCfg.desktopImageUrl &&
                                        bannerCfg.desktopImageUrl.trim())
                                  )}
                                  onChangeVideoUrl={(val) =>
                                    updateCategoryBanner(
                                      bKey,
                                      'kids',
                                      cat.name,
                                      (prev) => ({
                                        ...prev,
                                        videoUrl: val,
                                        enabled: Boolean(
                                          val.trim() ||
                                            (prev.desktopVideoUrl &&
                                              prev.desktopVideoUrl.trim()) ||
                                            (prev.imageUrl &&
                                              prev.imageUrl.trim()) ||
                                            (prev.desktopImageUrl &&
                                              prev.desktopImageUrl.trim())
                                        ),
                                      })
                                    )
                                  }
                                  onUploadVideo={(url) =>
                                    updateCategoryBanner(
                                      bKey,
                                      'kids',
                                      cat.name,
                                      (prev) => ({
                                        ...prev,
                                        videoUrl: url,
                                        enabled: true,
                                      }),
                                      `Uploaded new banner video for ${cat.name}`
                                    )
                                  }
                                  onRequestDeleteVideo={() =>
                                    setVideoPendingDelete({
                                      label: `${cat.name} In-Feed Banner Video`,
                                      description: `This will remove the video from ${cat.name} and permanently delete the video file from Cloudflare R2 storage.`,
                                      onConfirm: () =>
                                        updateCategoryBanner(
                                          bKey,
                                          'kids',
                                          cat.name,
                                          (prev) => ({
                                            ...prev,
                                            videoUrl: '',
                                            enabled: Boolean(
                                              (prev.desktopVideoUrl &&
                                                prev.desktopVideoUrl.trim()) ||
                                                (prev.imageUrl &&
                                                  prev.imageUrl.trim()) ||
                                                (prev.desktopImageUrl &&
                                                  prev.desktopImageUrl.trim())
                                            ),
                                          }),
                                          `Deleted banner video from ${cat.name}`
                                        ),
                                    })
                                  }
                                  onChangeDesktopVideoUrl={(val) =>
                                    updateCategoryBanner(
                                      bKey,
                                      'kids',
                                      cat.name,
                                      (prev) => ({
                                        ...prev,
                                        desktopVideoUrl: val,
                                        enabled: Boolean(
                                          val.trim() ||
                                            (prev.videoUrl &&
                                              prev.videoUrl.trim()) ||
                                            (prev.imageUrl &&
                                              prev.imageUrl.trim()) ||
                                            (prev.desktopImageUrl &&
                                              prev.desktopImageUrl.trim())
                                        ),
                                      })
                                    )
                                  }
                                  onUploadDesktopVideo={(url) =>
                                    updateCategoryBanner(
                                      bKey,
                                      'kids',
                                      cat.name,
                                      (prev) => ({
                                        ...prev,
                                        desktopVideoUrl: url,
                                        enabled: true,
                                      }),
                                      `Uploaded desktop banner video for ${cat.name}`
                                    )
                                  }
                                  onRequestDeleteDesktopVideo={() =>
                                    setVideoPendingDelete({
                                      label: `${cat.name} Desktop Banner Video`,
                                      description: `This will remove the desktop video override from ${cat.name} and permanently delete the video file from Cloudflare R2 storage.`,
                                      onConfirm: () =>
                                        updateCategoryBanner(
                                          bKey,
                                          'kids',
                                          cat.name,
                                          (prev) => ({
                                            ...prev,
                                            desktopVideoUrl: '',
                                            enabled: Boolean(
                                              (prev.videoUrl &&
                                                prev.videoUrl.trim()) ||
                                                (prev.imageUrl &&
                                                  prev.imageUrl.trim()) ||
                                                (prev.desktopImageUrl &&
                                                  prev.desktopImageUrl.trim())
                                            ),
                                          }),
                                          `Deleted desktop banner video from ${cat.name}`
                                        ),
                                    })
                                  }
                                />
                              </div>
                            </div>
                          </div>
                        );
                      }
                    )}

                    {/* Dedicated Kids' New Arrivals Category In-Feed Banner Card */}
                    {(() => {
                      const bKey = getCategoryBannerKey('/new-arrivals', 'kids');
                      const catDisplayName = 'New Arrival (Kids)';
                      const storedBanner = localSiteBanners.categoryBanners?.[bKey];
                      const bannerCfg =
                        storedBanner ||
                        buildDefaultCategoryBannerForCategory(
                          'collection',
                          catDisplayName,
                          bKey
                        );
                      const isBannerActive =
                        Boolean(bannerCfg.enabled) &&
                        Boolean(
                          (bannerCfg.imageUrl && bannerCfg.imageUrl.trim()) ||
                            (bannerCfg.desktopImageUrl &&
                              bannerCfg.desktopImageUrl.trim()) ||
                            (bannerCfg.videoUrl && bannerCfg.videoUrl.trim()) ||
                            (bannerCfg.desktopVideoUrl &&
                              bannerCfg.desktopVideoUrl.trim())
                        );

                      return (
                        <div
                          key={bKey}
                          data-testid="admin-banner-card-new-arrivals-kids"
                          className="bg-[#18181C] border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                            <div className="space-y-1">
                              <div className="text-xs font-bold uppercase text-white flex flex-wrap items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-white text-zinc-950 font-mono-tabular text-[11px] font-extrabold">
                                  COLLECTION
                                </span>
                                <span>Kids · {catDisplayName}</span>
                              </div>
                              <div className="text-[11px] text-zinc-400">
                                Banner appears between products in /new-arrivals/kids (Kids&apos; New Arrivals)
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  updateCategoryBanner(
                                    bKey,
                                    'collection',
                                    catDisplayName,
                                    (prev) => {
                                      const nextEnabled = !isBannerActive;
                                      const fallbackDefault =
                                        buildDefaultCategoryBannerForCategory(
                                          'collection',
                                          catDisplayName,
                                          bKey
                                        );
                                      return {
                                        ...prev,
                                        enabled: nextEnabled,
                                        imageUrl:
                                          nextEnabled &&
                                          (!prev.imageUrl ||
                                            !prev.imageUrl.trim())
                                            ? fallbackDefault.imageUrl
                                            : prev.imageUrl,
                                      };
                                    },
                                    `${catDisplayName} Banner ${
                                      isBannerActive
                                        ? 'Removed/Hidden'
                                        : 'Added/Enabled'
                                    }`
                                  )
                                }
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer ${
                                  isBannerActive
                                    ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/70'
                                    : 'bg-zinc-900 text-zinc-400 border border-zinc-700'
                                }`}
                              >
                                {isBannerActive ? (
                                  <>
                                    <Eye className="w-3 h-3" />
                                    <span>Banner: ON</span>
                                  </>
                                ) : (
                                  <>
                                    <EyeOff className="w-3 h-3" />
                                    <span>Banner: OFF</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                            <div className="sm:col-span-4 aspect-[4/3] rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800 relative">
                              {isBannerActive ? (
                                <CategoryBannerMedia
                                  imageUrl={bannerCfg.imageUrl}
                                  desktopImageUrl={bannerCfg.desktopImageUrl}
                                  videoUrl={bannerCfg.videoUrl}
                                  desktopVideoUrl={bannerCfg.desktopVideoUrl}
                                  alt={`${catDisplayName} In-Feed Banner`}
                                  categoryName="MINIS 1 To 5"
                                  lazyVideo={true}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[10px] text-zinc-500 uppercase tracking-wider text-center p-2">
                                  No Banner Active (Hidden on Website)
                                </div>
                              )}
                            </div>

                            <div className="sm:col-span-8 space-y-2.5">
                              <div className="flex flex-col gap-1.5">
                                <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                  In-Feed Banner Image URL for {catDisplayName} (Primary / Mobile &amp; Default)
                                </label>
                                <input
                                  type="text"
                                  value={bannerCfg.imageUrl}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    updateCategoryBanner(
                                      bKey,
                                      'collection',
                                      catDisplayName,
                                      (prev) => ({
                                        ...prev,
                                        imageUrl: val,
                                        enabled: Boolean(
                                          val.trim() ||
                                            (prev.desktopImageUrl &&
                                              prev.desktopImageUrl.trim()) ||
                                            (prev.videoUrl &&
                                              prev.videoUrl.trim()) ||
                                            (prev.desktopVideoUrl &&
                                              prev.desktopVideoUrl.trim())
                                        ),
                                      })
                                    );
                                  }}
                                  placeholder="https://... (Leave empty or click Delete Banner for no banner)"
                                  className="w-full px-2.5 py-1.5 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                                />
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                                  <span>Show after:</span>
                                  <select
                                    value={bannerCfg.insertAfterCount || 4}
                                    onChange={(e) =>
                                      updateCategoryBanner(
                                        bKey,
                                        'collection',
                                        catDisplayName,
                                        (prev) => ({
                                          ...prev,
                                          insertAfterCount: Number(
                                            e.target.value
                                          ),
                                        }),
                                        `Updated ${catDisplayName} banner position`
                                      )
                                    }
                                    className="px-2 py-1 bg-zinc-900 border border-zinc-700 rounded text-xs text-white"
                                  >
                                    <option value={2}>2 products</option>
                                    <option value={4}>4 products</option>
                                    <option value={6}>6 products</option>
                                    <option value={8}>8 products</option>
                                  </select>
                                </div>

                                <div className="flex items-center gap-2">
                                  <R2ImageUploadButton
                                    compact={true}
                                    ariaLabel={`Upload banner photo for ${catDisplayName}`}
                                    label={
                                      bannerCfg.imageUrl &&
                                      bannerCfg.imageUrl.trim()
                                        ? 'Replace Photo'
                                        : 'Upload Banner'
                                    }
                                    onUploaded={(url) =>
                                      updateCategoryBanner(
                                        bKey,
                                        'collection',
                                        catDisplayName,
                                        (prev) => ({
                                          ...prev,
                                          imageUrl: url,
                                          enabled: true,
                                        }),
                                        `Uploaded new banner for ${catDisplayName}`
                                      )
                                    }
                                  />
                                  {(isBannerActive ||
                                    bannerCfg.imageUrl ||
                                    bannerCfg.desktopImageUrl ||
                                    bannerCfg.videoUrl ||
                                    bannerCfg.desktopVideoUrl) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAdminConfirmAction({
                                          title: 'Are you sure you want to delete this banner?',
                                          description: `This will remove the ${catDisplayName} in-feed banner and permanently delete its uploaded media from storage.`,
                                          confirmLabel: 'Yes, Delete Banner',
                                          onConfirm: () =>
                                            updateCategoryBanner(
                                              bKey,
                                              'collection',
                                              catDisplayName,
                                              (prev) => ({
                                                ...prev,
                                                imageUrl: '',
                                                desktopImageUrl: '',
                                                videoUrl: '',
                                                desktopVideoUrl: '',
                                                enabled: false,
                                              }),
                                              `Removed banner from ${catDisplayName} — no banner will appear in this category`
                                            ),
                                        })
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-red-200 border border-red-800/70 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                                    >
                                      Delete Banner
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Optional Desktop Banner Override */}
                              <div className="pt-2 border-t border-zinc-800/80 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <label className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400">
                                    Optional Desktop Override (2560&times;1600 Wide Desktop Crop)
                                  </label>
                                  <span className="text-[9px] font-mono-tabular uppercase tracking-wider text-zinc-500">
                                    {bannerCfg.desktopImageUrl &&
                                    bannerCfg.desktopImageUrl.trim()
                                      ? 'Custom Desktop Active'
                                      : 'Using Mobile Banner'}
                                  </span>
                                </div>
                                <div className="flex flex-col gap-2">
                                  <input
                                    type="text"
                                    value={bannerCfg.desktopImageUrl || ''}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      updateCategoryBanner(
                                        bKey,
                                        'collection',
                                        catDisplayName,
                                        (prev) => ({
                                          ...prev,
                                          desktopImageUrl: val,
                                          enabled: Boolean(
                                            val.trim() ||
                                              (prev.imageUrl &&
                                                prev.imageUrl.trim()) ||
                                              (prev.videoUrl &&
                                                prev.videoUrl.trim()) ||
                                              (prev.desktopVideoUrl &&
                                                prev.desktopVideoUrl.trim())
                                          ),
                                        })
                                      );
                                    }}
                                    placeholder="Optional Desktop Banner URL (falls back to Mobile if empty)"
                                    className="w-full px-2.5 py-1.5 text-xs bg-zinc-900/80 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                                  />
                                  <div className="flex flex-wrap items-center gap-2">
                                    <R2ImageUploadButton
                                      compact={true}
                                      ariaLabel={`Upload desktop banner photo for ${catDisplayName}`}
                                      label="Upload Desktop Version (Optional)"
                                      compressionOptions={
                                        DESKTOP_BANNER_COMPRESSION_OPTIONS
                                      }
                                      onUploaded={(url) =>
                                        updateCategoryBanner(
                                          bKey,
                                          'collection',
                                          catDisplayName,
                                          (prev) => ({
                                            ...prev,
                                            desktopImageUrl: url,
                                            enabled: true,
                                          }),
                                          `Uploaded desktop banner override for ${catDisplayName}`
                                        )
                                      }
                                    />
                                    {Boolean(
                                      bannerCfg.desktopImageUrl &&
                                        bannerCfg.desktopImageUrl.trim()
                                    ) && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateCategoryBanner(
                                            bKey,
                                            'collection',
                                            catDisplayName,
                                            (prev) => ({
                                              ...prev,
                                              desktopImageUrl: '',
                                            }),
                                            `Reset ${catDisplayName} desktop banner to same as mobile`
                                          )
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                                      >
                                        Reset Desktop to Same as Mobile
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <CategoryBannerVideoControls
                                label={catDisplayName}
                                videoUrl={bannerCfg.videoUrl}
                                desktopVideoUrl={bannerCfg.desktopVideoUrl}
                                hasImage={Boolean(
                                  (bannerCfg.imageUrl &&
                                    bannerCfg.imageUrl.trim()) ||
                                    (bannerCfg.desktopImageUrl &&
                                      bannerCfg.desktopImageUrl.trim())
                                )}
                                onChangeVideoUrl={(val) =>
                                  updateCategoryBanner(
                                    bKey,
                                    'collection',
                                    catDisplayName,
                                    (prev) => ({
                                      ...prev,
                                      videoUrl: val,
                                      enabled: Boolean(
                                        val.trim() ||
                                          (prev.desktopVideoUrl &&
                                            prev.desktopVideoUrl.trim()) ||
                                          (prev.imageUrl &&
                                            prev.imageUrl.trim()) ||
                                          (prev.desktopImageUrl &&
                                            prev.desktopImageUrl.trim())
                                      ),
                                    })
                                  )
                                }
                                onUploadVideo={(url) =>
                                  updateCategoryBanner(
                                    bKey,
                                    'collection',
                                    catDisplayName,
                                    (prev) => ({
                                      ...prev,
                                      videoUrl: url,
                                      enabled: true,
                                    }),
                                    `Uploaded new banner video for ${catDisplayName}`
                                  )
                                }
                                onRequestDeleteVideo={() =>
                                  setVideoPendingDelete({
                                    label: `${catDisplayName} In-Feed Banner Video`,
                                    description: `This will remove the video from ${catDisplayName} and permanently delete the video file from Cloudflare R2 storage.`,
                                    onConfirm: () =>
                                      updateCategoryBanner(
                                        bKey,
                                        'collection',
                                        catDisplayName,
                                        (prev) => ({
                                          ...prev,
                                          videoUrl: '',
                                          enabled: Boolean(
                                            (prev.desktopVideoUrl &&
                                              prev.desktopVideoUrl.trim()) ||
                                              (prev.imageUrl &&
                                                prev.imageUrl.trim()) ||
                                              (prev.desktopImageUrl &&
                                                prev.desktopImageUrl.trim())
                                          ),
                                        }),
                                        `Deleted banner video from ${catDisplayName}`
                                      ),
                                  })
                                }
                                onChangeDesktopVideoUrl={(val) =>
                                  updateCategoryBanner(
                                    bKey,
                                    'collection',
                                    catDisplayName,
                                    (prev) => ({
                                      ...prev,
                                      desktopVideoUrl: val,
                                      enabled: Boolean(
                                        val.trim() ||
                                          (prev.videoUrl &&
                                            prev.videoUrl.trim()) ||
                                          (prev.imageUrl &&
                                            prev.imageUrl.trim()) ||
                                          (prev.desktopImageUrl &&
                                            prev.desktopImageUrl.trim())
                                      ),
                                    })
                                  )
                                }
                                onUploadDesktopVideo={(url) =>
                                  updateCategoryBanner(
                                    bKey,
                                    'collection',
                                    catDisplayName,
                                    (prev) => ({
                                      ...prev,
                                      desktopVideoUrl: url,
                                      enabled: true,
                                    }),
                                    `Uploaded desktop banner video for ${catDisplayName}`
                                  )
                                }
                                onRequestDeleteDesktopVideo={() =>
                                  setVideoPendingDelete({
                                    label: `${catDisplayName} Desktop Banner Video`,
                                    description: `This will remove the desktop video override from ${catDisplayName} and permanently delete the video file from Cloudflare R2 storage.`,
                                    onConfirm: () =>
                                      updateCategoryBanner(
                                        bKey,
                                        'collection',
                                        catDisplayName,
                                        (prev) => ({
                                          ...prev,
                                          desktopVideoUrl: '',
                                          enabled: Boolean(
                                            (prev.videoUrl &&
                                              prev.videoUrl.trim()) ||
                                              (prev.imageUrl &&
                                                prev.imageUrl.trim()) ||
                                              (prev.desktopImageUrl &&
                                                prev.desktopImageUrl.trim())
                                          ),
                                        }),
                                        `Deleted desktop banner video from ${catDisplayName}`
                                      ),
                                  })
                                }
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =====================================================================
              SECTION 5: ORDERS QUEUE
             ===================================================================== */}
          {activeTab === 'orders' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
                <div>
                  <h1 className="font-display text-xl font-bold uppercase tracking-wider text-white">
                    Client Orders Queue
                  </h1>
                  <p className="text-xs text-zinc-400 mt-1">
                    Review incoming orders with full client name, delivery
                    location, product color/size, delivery fee, and total price.
                    Click Accept (✓) to reduce stock or Reject (✕).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 sm:gap-5 text-xs font-mono-tabular text-zinc-300">
                  <span>
                    Pending: <strong className="text-white">{pendingOrders.length}</strong>
                  </span>
                  <span>
                    Accepted:{' '}
                    <strong className="text-emerald-400">
                      {orders.filter((o) => o.status === 'accepted').length}
                    </strong>
                  </span>
                  <span>
                    Rejected:{' '}
                    <strong className="text-red-400">
                      {orders.filter((o) => o.status === 'rejected').length}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 bg-[#18181C] border border-zinc-800 rounded-xl px-4 py-2.5">
                <Search className="w-4 h-4 text-zinc-500 shrink-0" />
                <input
                  type="search"
                  value={orderSearchQuery}
                  onChange={(e) => setOrderSearchQuery(e.target.value)}
                  placeholder="Search orders by customer name or order number (e.g. SAMO-8491)..."
                  aria-label="Filter orders by customer name or order number"
                  className="w-full text-xs text-white placeholder:text-zinc-500 focus:outline-none bg-transparent"
                />
              </div>

              {filteredOrders.length === 0 ? (
                <div className="p-12 bg-[#18181C] border border-zinc-800 rounded-2xl text-center text-xs text-zinc-400 uppercase tracking-wider">
                  No orders matching your selection.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredOrders.map((order) => (
                    <div
                      key={order.id}
                      className="bg-[#18181C] border border-zinc-800 rounded-2xl p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center"
                    >
                      <div className="lg:col-span-3 flex items-center gap-4">
                        <div className="w-16 h-20 rounded-lg overflow-hidden border border-zinc-700 shrink-0">
                          <ProductImage
                            src={order.primaryProductImage}
                            alt={order.primaryProductName}
                            compact={true}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div>
                          <div className="font-mono-tabular text-xs font-bold text-white">
                            {order.orderNumber}
                          </div>
                          <div className="text-[11px] text-zinc-400 mt-0.5">
                            {new Date(order.createdAt).toLocaleString()}
                          </div>
                          <div className="mt-1.5 text-[11px] font-bold uppercase tracking-wider">
                            Status:{' '}
                            <span
                              className={
                                order.status === 'accepted'
                                  ? 'text-emerald-400'
                                  : order.status === 'rejected'
                                  ? 'text-red-400'
                                  : 'text-amber-400'
                              }
                            >
                              {order.status.toUpperCase()}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="lg:col-span-3 text-xs space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          Client &amp; Delivery Location
                        </div>
                        <div className="font-bold text-white">
                          {order.customerName}
                        </div>
                        <div className="text-zinc-300">
                          {order.shippingLocation}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {order.customerPhone} · {order.customerEmail}
                        </div>
                      </div>

                      <div className="lg:col-span-3 text-xs space-y-1.5 min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          Ordered Garments &amp; Total
                        </div>
                        <div className="font-semibold text-white">
                          {order.primaryProductName} — Size:{' '}
                          <span className="underline">
                            {order.primaryProductSize}
                          </span>
                        </div>
                        {Array.isArray(order.orderedItems) &&
                          order.orderedItems.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {order.orderedItems.map((oi, oiIdx) => {
                                const matchedP = products.find(
                                  (p) => p.id === oi.productId
                                );
                                const rawRef =
                                  oi.garmentCode ||
                                  (matchedP
                                    ? resolveProductGarmentCode(matchedP, {
                                        selectedColor: oi.selectedColor,
                                        selectedSetSizes: oi.selectedSetSizes,
                                        allProducts: products,
                                      })
                                    : undefined);
                                const formatted = formatGarmentCodeRef(rawRef);
                                if (!formatted) return null;
                                return (
                                  <span
                                    key={`${oi.productId}-${oiIdx}`}
                                    className="px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 font-mono-tabular text-[10px] font-semibold text-zinc-200"
                                  >
                                    {formatted}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        <div className="text-[11px] text-zinc-400 leading-relaxed break-words">
                          {order.itemsSummary}
                        </div>
                        {(() => {
                          const orderStockAlerts = getOrderStockAlerts(order);
                          if (orderStockAlerts.length === 0) return null;
                          return (
                            <div className="space-y-1.5 pt-1">
                              {orderStockAlerts.map((alert) => (
                                <div
                                  key={alert.id}
                                  data-testid="orders-tab-stock-alert"
                                  className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-bold tracking-wide flex items-start gap-1.5 ${
                                    alert.type === 'product'
                                      ? 'bg-red-950/85 border-red-700/80 text-red-200'
                                      : 'bg-amber-950/85 border-amber-700/80 text-amber-200'
                                  }`}
                                >
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                  <span>{alert.message}</span>
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                        <div className="pt-1 flex flex-wrap items-center gap-2 font-mono-tabular text-[11px] text-zinc-300">
                          <span>
                            Subtotal:{' '}
                            <strong>${order.subtotal.toLocaleString()}</strong>
                          </span>
                          <span>·</span>
                          <span className="text-white font-bold text-xs">
                            Total: ${order.totalPrice.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div className="lg:col-span-3 flex flex-wrap items-center justify-start lg:justify-end gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-zinc-800/80 shrink-0">
                        {(order.paymentMethod === 'Whish/OMT Payment' ||
                          order.paymentMethod === 'Whish' ||
                          order.paymentMethod === 'OMT' ||
                          String(order.paymentMethod || '')
                            .toLowerCase()
                            .includes('whish') ||
                          String(order.paymentMethod || '')
                            .toLowerCase()
                            .includes('omt')) &&
                          (!order.paymentVerified ? (
                            <button
                              type="button"
                              onClick={() =>
                                onConfirmOrderPayment
                                  ? onConfirmOrderPayment(order.id)
                                  : onUpdateOrderStatus(order.id, 'accepted')
                              }
                              aria-label={`Confirm Whish/OMT payment received and send client confirmation email for order ${order.orderNumber}`}
                              className="w-full sm:w-auto px-3 py-2 rounded-xl border border-emerald-500 bg-emerald-950/90 hover:bg-emerald-600 text-emerald-300 hover:text-white text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <span className="flex items-center gap-1.5 shrink-0">
                                <img
                                  src="https://images.samoweave.com/logo/samo-whish-.png"
                                  alt="Whish"
                                  className="h-3.5 sm:h-4 w-auto object-contain shrink-0"
                                />
                                <img
                                  src="https://images.samoweave.com/logo/samo-omt.png"
                                  alt="OMT"
                                  className="h-3.5 sm:h-4 w-auto object-contain shrink-0"
                                />
                              </span>
                              <span>Payment Received? Yes — Send Client Email</span>
                            </button>
                          ) : (
                            <span className="w-full sm:w-auto px-3 py-1.5 rounded-xl border border-emerald-700/80 bg-emerald-950/50 text-emerald-300 text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5">
                              <span className="flex items-center gap-1.5 shrink-0">
                                <img
                                  src="https://images.samoweave.com/logo/samo-whish-.png"
                                  alt="Whish"
                                  className="h-3.5 sm:h-4 w-auto object-contain shrink-0"
                                />
                                <img
                                  src="https://images.samoweave.com/logo/samo-omt.png"
                                  alt="OMT"
                                  className="h-3.5 sm:h-4 w-auto object-contain shrink-0"
                                />
                              </span>
                              <span>✓ Payment Received · Email Sent</span>
                            </span>
                          ))}

                        <button
                          type="button"
                          onClick={() =>
                            onUpdateOrderStatus(order.id, 'accepted')
                          }
                          aria-label={`Accept order ${order.orderNumber}`}
                          className={`px-3.5 py-2 rounded-xl border text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer ${
                            order.status === 'accepted'
                              ? 'bg-emerald-600 text-white border-emerald-500'
                              : 'bg-zinc-900 text-emerald-400 border-emerald-700 hover:bg-emerald-600 hover:text-white'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                          <span>Accept</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onUpdateOrderStatus(order.id, 'rejected')
                          }
                          title="Reject order and restore deducted item stock quantities back to inventory"
                          aria-label={`Reject order ${order.orderNumber}`}
                          className={`px-3.5 py-2 rounded-xl border text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer ${
                            order.status === 'rejected'
                              ? 'bg-red-600 text-white border-red-500'
                              : 'bg-zinc-900 text-red-400 border-red-700 hover:bg-red-600 hover:text-white'
                          }`}
                        >
                          <X className="w-4 h-4" />
                          <span>Reject</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setOrderPendingDelete(order)}
                          title="Permanently delete order from Cloudflare and Admin Dashboard"
                          aria-label={`Delete order ${order.orderNumber}`}
                          className="p-2 rounded-xl text-zinc-400 hover:text-red-400 border border-zinc-800 hover:border-red-800 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Order Permanent Deletion Confirmation Modal */}
              {orderPendingDelete && (
                <div
                  className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
                  onClick={() => setOrderPendingDelete(null)}
                >
                  <div
                    className="bg-[#18181C] border border-zinc-700 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-red-400 block">
                          PERMANENT ORDER DELETION
                        </span>
                        <h3 className="text-base font-bold text-white mt-1">
                          Are you sure you want to permanently delete Order #{orderPendingDelete.orderNumber}?
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOrderPendingDelete(null)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                        aria-label="Close delete confirmation"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-300 space-y-2 leading-relaxed">
                      <p>
                        Client:{' '}
                        <strong className="text-white">
                          {orderPendingDelete.customerName}
                        </strong>{' '}
                        · Total:{' '}
                        <strong className="text-white">
                          ${orderPendingDelete.totalPrice.toLocaleString()}
                        </strong>
                      </p>
                      <p className="text-zinc-400">
                        This will permanently remove{' '}
                        <strong className="text-white">
                          #{orderPendingDelete.orderNumber}
                        </strong>{' '}
                        from Cloudflare D1 and your Admin Orders list so it will never appear again.
                      </p>
                      <p className="text-amber-300/90 text-[11px]">
                        Note: Deleting an order does not change product inventory. If you need to return the ordered item&apos;s quantity back to stock, click <strong>Cancel</strong> and click <strong>Reject</strong> on the order first.
                      </p>
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => setOrderPendingDelete(null)}
                        className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const targetId = orderPendingDelete.id;
                          setOrderPendingDelete(null);
                          onDeleteOrder(targetId);
                        }}
                        className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Yes, Permanently Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =====================================================================
              SECTION 6: PREORDERS / OUT-OF-STOCK ALERTS
             ===================================================================== */}
          {activeTab === 'preorders' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
                <div>
                  <h1 className="font-display text-xl font-bold uppercase tracking-wider text-white">
                    Client Preorders &amp; Out-of-Stock Alerts
                  </h1>
                  <p className="text-xs text-zinc-400 mt-1">
                    Customer requests submitted for out-of-stock sizes or items
                    toggled off in the catalog.
                  </p>
                </div>
              </div>

              {validPreorders.length === 0 ? (
                <div className="p-12 bg-[#18181C] border border-zinc-800 rounded-2xl text-center text-xs text-zinc-400 uppercase tracking-wider">
                  No out-of-stock preorders received yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {validPreorders.map((pre) => (
                    <div
                      key={pre.id}
                      className="bg-[#18181C] border border-zinc-800 rounded-2xl p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
                    >
                      <div className="lg:col-span-4 flex items-center gap-3.5">
                        <div className="w-14 h-16 rounded-lg overflow-hidden border border-zinc-700 shrink-0">
                          <ProductImage
                            src={pre.productImage}
                            alt={pre.productName}
                            compact={true}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                            {(pre.department || 'women').toUpperCase()} ·{' '}
                            {pre.category || 'Collection'}
                          </div>
                          <div className="text-xs font-bold text-white truncate">
                            {pre.productName}
                          </div>
                          <div className="text-[11px] font-mono-tabular text-zinc-400 mt-0.5">
                            {new Date(pre.createdAt).toLocaleString()}
                          </div>
                        </div>
                      </div>

                      <div className="lg:col-span-3 text-xs space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          Requested Size / Color
                        </div>
                        <div className="font-mono-tabular font-bold text-white">
                          Size: {pre.selectedSize}
                          {pre.selectedColor
                            ? ` · Color: ${pre.selectedColor}`
                            : ''}
                        </div>
                      </div>

                      <div className="lg:col-span-3 text-xs space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          Customer Contact
                        </div>
                        <div className="font-mono-tabular font-bold text-white break-all">
                          {pre.customerContact}
                        </div>
                      </div>

                      <div className="lg:col-span-2 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdatePreorderStatus(
                              pre.id,
                              pre.status === 'pending' ? 'notified' : 'pending'
                            )
                          }
                          className={`px-3 py-2 rounded-xl border text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${
                            pre.status === 'notified'
                              ? 'bg-emerald-600 text-white border-emerald-500'
                              : 'bg-white text-zinc-950 border-white hover:bg-zinc-200'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            {pre.status === 'notified'
                              ? 'Notified'
                              : 'Mark Notified'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setAdminConfirmAction({
                              title: 'Are you sure you want to delete this preorder?',
                              description: `You are about to remove the preorder request for "${pre.productName}" (${pre.customerContact}).`,
                              confirmLabel: 'Yes, Delete Preorder',
                              onConfirm: () => onDeletePreorder(pre.id),
                            })
                          }
                          aria-label={`Delete preorder for ${pre.productName}`}
                          className="p-2 rounded-xl text-zinc-400 hover:text-red-400 border border-zinc-800 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* =====================================================================
              SECTION 7: PROMO CODES (% OR $)
             ===================================================================== */}
          {activeTab === 'promos' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-[#18181C] border border-zinc-800 rounded-2xl p-6 space-y-5">
                <div>
                  <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white">
                    Add Promo Code (% or $)
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    Create checkout promo codes with either a percentage (%) or
                    fixed dollar ($) discount.
                  </p>
                </div>

                {promoFeedback && (
                  <div className="p-3 rounded-xl bg-white text-zinc-950 text-xs font-semibold">
                    {promoFeedback}
                  </div>
                )}

                <form onSubmit={handleCreatePromoSubmit} className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                      Promo Code *
                    </label>
                    <input
                      type="text"
                      required
                      value={newPromoCode}
                      onChange={(e) =>
                        setNewPromoCode(e.target.value.toUpperCase())
                      }
                      placeholder="E.g. SAMO20 or VIP150"
                      className="w-full px-3 py-2 text-xs font-mono-tabular uppercase bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                        Discount Type *
                      </label>
                      <select
                        value={newPromoType}
                        onChange={(e) =>
                          setNewPromoType(
                            e.target.value as 'percentage' | 'fixed'
                          )
                        }
                        className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white"
                      >
                        <option value="percentage">Percentage (%)</option>
                        <option value="fixed">Dollar Amount ($)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                        Amount ({newPromoType === 'percentage' ? '%' : '$'}) *
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        value={newPromoValue}
                        onChange={(e) => setNewPromoValue(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono-tabular bg-zinc-900 border border-zinc-700 rounded-lg text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                      Max Uses Per Email
                    </label>
                    <select
                      value={newPromoMaxUsesPerEmail}
                      onChange={(e) =>
                        setNewPromoMaxUsesPerEmail(e.target.value)
                      }
                      aria-label="Max Uses Per Email"
                      className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                    >
                      <option value="1">1 Use Per Email</option>
                      <option value="2">2 Uses Per Email</option>
                      <option value="3">3 Uses Per Email</option>
                      <option value="5">5 Uses Per Email</option>
                      <option value="0">Unlimited</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 px-4 rounded-xl bg-white text-zinc-950 text-xs font-bold uppercase tracking-wider hover:bg-zinc-200 cursor-pointer"
                  >
                    + Create Promo Code
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 bg-[#18181C] border border-zinc-800 rounded-2xl p-6">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white pb-3 border-b border-zinc-800">
                  Active Promo Codes ({promoCodes.length})
                </h3>
                <div className="divide-y divide-zinc-800 mt-2">
                  {promoCodes.map((promo) => {
                    const maxPerEmail =
                      typeof promo.maxUsesPerEmail === 'number' &&
                      promo.maxUsesPerEmail > 0
                        ? promo.maxUsesPerEmail
                        : 0;
                    return (
                      <div
                        key={promo.id}
                        className="py-3.5 flex items-center justify-between gap-4"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-tabular text-xs font-bold text-white">
                              {promo.code}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[10px] font-mono-tabular font-semibold uppercase tracking-wider text-zinc-300">
                              {maxPerEmail === 1
                                ? '1 Use Per Email'
                                : maxPerEmail > 1
                                ? `${maxPerEmail} Uses Per Email`
                                : 'Unlimited Per Email'}
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-400 mt-0.5">
                            {promo.discountType === 'percentage'
                              ? `${promo.discountValue}% Off Order Subtotal`
                              : `$${promo.discountValue.toLocaleString()} Off Order Subtotal`}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPromoPendingDelete(promo)}
                          aria-label={`Delete promo code ${promo.code}`}
                          className="p-2 rounded-lg text-zinc-400 hover:text-red-400 border border-zinc-800 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* =====================================================================
              SECTION 8: SAMO NEWSLETTER SUBSCRIBERS & HOMEPAGE POP-UP (CLOUDFLARE R2)
             ===================================================================== */}
          {activeTab === 'newsletter' && (
            <div className="space-y-6">
              {/* HOMEPAGE 10% OFF NEWSLETTER POP-UP CONFIGURATION PANEL */}
              <div className="bg-[#18181C] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base sm:text-lg font-bold uppercase tracking-wider text-white">
                        Homepage Newsletter Pop-Up (10% OFF · Code: SAMO10)
                      </h2>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          newsletterPopupConfig.enabled
                            ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-700/70'
                            : 'bg-zinc-900 text-zinc-400 border border-zinc-700'
                        }`}
                      >
                        {newsletterPopupConfig.enabled
                          ? `ACTIVE · Pops after ${newsletterPopupConfig.delaySeconds}s (${newsletterPopupConfig.maxTimesPerDay}x/day per IP)`
                          : 'OFF · Hidden on Homepage'}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-1">
                      Appears on the Homepage after your chosen seconds and
                      daily IP limit. Features a single{' '}
                      <strong className="text-zinc-200">
                        Enter your Email Or Number
                      </strong>{' '}
                      box before revealing the{' '}
                      <strong className="text-white">SAMO10</strong> (10% OFF)
                      promo code.
                    </p>
                  </div>

                  {/* Toggle Switch ON / OFF */}
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-bold text-zinc-200">
                      {newsletterPopupConfig.enabled
                        ? 'Pop-Up ON'
                        : 'Pop-Up OFF'}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={newsletterPopupConfig.enabled}
                      aria-label="Toggle Homepage Newsletter Pop-Up On or Off"
                      onClick={async () => {
                        const nextEnabled = !newsletterPopupConfig.enabled;
                        await commitNewsletterPopupDraft({
                          enabled: nextEnabled,
                        });
                        setItemFeedback(
                          nextEnabled
                            ? '✓ Homepage Newsletter Pop-Up turned ON'
                            : 'Homepage Newsletter Pop-Up turned OFF'
                        );
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 items-center ${
                        newsletterPopupConfig.enabled
                          ? 'bg-white border-white'
                          : 'bg-zinc-800 border-zinc-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-200 ${
                          newsletterPopupConfig.enabled
                            ? 'translate-x-5 bg-zinc-950'
                            : 'translate-x-1 bg-zinc-400'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Timing & IP Frequency + Editable Copy */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                      Appear After Entering Website (Seconds)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Appear After Entering Website (Seconds)"
                      placeholder="10"
                      value={popupDelayDraft}
                      onFocus={() => {
                        popupUserEditedRef.current = true;
                      }}
                      onChange={(e) => {
                        popupUserEditedRef.current = true;
                        const raw = e.target.value.replace(/[^\d]/g, '');
                        const cleaned = raw.replace(/^0+(?=\d)/, '');
                        setPopupDelayDraft(cleaned);
                      }}
                      onBlur={() => {
                        void commitNewsletterPopupDraft();
                      }}
                      className="w-full px-3 py-2 text-xs font-mono-tabular bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                      Times Per Day (Per User IP Address)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Times Per Day (Per User IP Address)"
                      placeholder="2"
                      value={popupMaxPerDayDraft}
                      onFocus={() => {
                        popupUserEditedRef.current = true;
                      }}
                      onChange={(e) => {
                        popupUserEditedRef.current = true;
                        const raw = e.target.value.replace(/[^\d]/g, '');
                        const cleaned = raw.replace(/^0+(?=\d)/, '');
                        setPopupMaxPerDayDraft(cleaned);
                      }}
                      onBlur={() => {
                        void commitNewsletterPopupDraft();
                      }}
                      className="w-full px-3 py-2 text-xs font-mono-tabular bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                      Unlocked Promo Code (10% OFF)
                    </label>
                    <input
                      type="text"
                      aria-label="Unlocked Promo Code (10% OFF)"
                      value={popupPromoCodeDraft}
                      onFocus={() => {
                        popupUserEditedRef.current = true;
                      }}
                      onChange={(e) => {
                        popupUserEditedRef.current = true;
                        setPopupPromoCodeDraft(e.target.value.toUpperCase());
                      }}
                      onBlur={() => {
                        void commitNewsletterPopupDraft();
                      }}
                      className="w-full px-3 py-2 text-xs font-mono-tabular font-bold uppercase bg-zinc-900 border border-zinc-700 rounded-lg text-emerald-400 focus:border-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                      Submit Button Label
                    </label>
                    <input
                      type="text"
                      aria-label="Submit Button Label"
                      value={popupButtonDraft}
                      onFocus={() => {
                        popupUserEditedRef.current = true;
                      }}
                      onChange={(e) => {
                        popupUserEditedRef.current = true;
                        setPopupButtonDraft(e.target.value);
                      }}
                      onBlur={() => {
                        void commitNewsletterPopupDraft();
                      }}
                      className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                    Pop-Up Main Headline
                  </label>
                  <input
                    type="text"
                    aria-label="Pop-Up Main Headline"
                    value={popupTitleDraft}
                    onFocus={() => {
                      popupUserEditedRef.current = true;
                    }}
                    onChange={(e) => {
                      popupUserEditedRef.current = true;
                      setPopupTitleDraft(e.target.value);
                    }}
                    onBlur={() => {
                      void commitNewsletterPopupDraft();
                    }}
                    className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                    Pop-Up Message / Content
                  </label>
                  <textarea
                    rows={2}
                    aria-label="Pop-Up Message / Content"
                    value={popupSubtitleDraft}
                    onFocus={() => {
                      popupUserEditedRef.current = true;
                    }}
                    onChange={(e) => {
                      popupUserEditedRef.current = true;
                      setPopupSubtitleDraft(e.target.value);
                    }}
                    onBlur={() => {
                      void commitNewsletterPopupDraft();
                    }}
                    className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      await commitNewsletterPopupDraft();
                      setItemFeedback(
                        '✓ Homepage Newsletter Pop-Up settings saved'
                      );
                    }}
                    className="px-4 py-2 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    Save Pop-Up Settings
                  </button>
                </div>
              </div>

              {/* SUBSCRIBERS DIRECTORY */}
              <div className="bg-[#18181C] border border-zinc-800 rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white">
                        SAMO Newsletter Subscribers
                      </h2>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-mono-tabular font-bold bg-white text-zinc-950">
                        {newsletterSubscribers.length}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-1">
                      Client emails &amp; phone numbers submitted via the
                      Homepage 10% Off Pop-Up and Storefront Footer,
                      automatically saved to Cloudflare R2 storage.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={newsletterSubscribers.length === 0}
                      onClick={() => {
                        const emailList = newsletterSubscribers
                          .map((s) => s.email)
                          .join(', ');
                        navigator.clipboard.writeText(emailList);
                        setCopiedNewsletter(true);
                        setTimeout(() => setCopiedNewsletter(false), 2500);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-zinc-500 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      {copiedNewsletter ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400">
                            Copied Emails!
                          </span>
                        </>
                      ) : (
                        <span>Copy All Emails</span>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={newsletterSubscribers.length === 0}
                      onClick={() => {
                        const csvHeader =
                          'Email,Phone,Source,SubscribedAt\n';
                        const csvRows = newsletterSubscribers
                          .map(
                            (s) =>
                              `"${s.email}","${s.phone || ''}","${
                                s.source || 'footer'
                              }","${s.subscribedAt}"`
                          )
                          .join('\n');
                        const blob = new Blob([csvHeader + csvRows], {
                          type: 'text/csv',
                        });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `samo-newsletter-subscribers-${new Date()
                          .toISOString()
                          .slice(0, 10)}.csv`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-bold uppercase tracking-wider flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export CSV</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <div className="relative flex-1 min-w-[200px] max-w-md">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="text"
                      value={newsletterSearchQuery}
                      onChange={(e) => setNewsletterSearchQuery(e.target.value)}
                      placeholder="Search subscriber email or phone..."
                      className="w-full pl-9 pr-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-white"
                    />
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Storage:{' '}
                    <code className="text-zinc-300">samo-images</code> /{' '}
                    <code className="text-zinc-300">
                      newsletter/subscribers.json
                    </code>
                  </div>
                </div>

                <div className="divide-y divide-zinc-800 border-t border-zinc-800 mt-4">
                  {(() => {
                    const q = newsletterSearchQuery.toLowerCase();
                    const filtered = newsletterSubscribers.filter(
                      (s) =>
                        s.email.toLowerCase().includes(q) ||
                        (s.phone || '').toLowerCase().includes(q)
                    );

                    if (filtered.length === 0) {
                      return (
                        <div className="py-12 text-center text-xs text-zinc-500">
                          {newsletterSubscribers.length === 0
                            ? 'No newsletter subscriptions yet. Submissions from the Homepage Pop-Up and Website Footer will automatically appear here and sync to Cloudflare R2.'
                            : 'No subscribers matching your search.'}
                        </div>
                      );
                    }

                    return filtered.map((sub, index) => {
                      const dateStr = sub.subscribedAt
                        ? new Date(sub.subscribedAt).toLocaleString(undefined, {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })
                        : 'Recent';

                      return (
                        <div
                          key={sub.id || sub.email}
                          className="py-3.5 flex items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-[11px] font-mono-tabular text-zinc-500 w-6">
                              {index + 1}.
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold text-white truncate">
                                  {sub.email}
                                </span>
                                {sub.phone && (
                                  <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200 font-mono-tabular text-[11px] inline-flex items-center gap-1">
                                    <Phone className="w-2.5 h-2.5" />
                                    {sub.phone}
                                  </span>
                                )}
                                {sub.source === 'popup' && (
                                  <span className="px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-800/60 text-emerald-300 text-[9px] font-bold uppercase tracking-wider">
                                    10% Pop-Up (SAMO10)
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-zinc-400 mt-0.5">
                                Subscribed: {dateStr}
                              </div>
                            </div>
                          </div>

                          {onDeleteNewsletterSubscriber && (
                            <button
                              type="button"
                              onClick={() =>
                                setAdminConfirmAction({
                                  title: 'Are you sure you want to remove this subscriber?',
                                  description: `You are about to permanently remove ${sub.email} from the SAMO Newsletter directory.`,
                                  confirmLabel: 'Yes, Remove Subscriber',
                                  onConfirm: () =>
                                    onDeleteNewsletterSubscriber(sub.id),
                                })
                              }
                              aria-label={`Delete subscriber ${sub.email}`}
                              title="Remove subscriber"
                              className="p-2 rounded-lg text-zinc-400 hover:text-red-400 border border-zinc-800 hover:border-red-900/50 transition-colors cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* =====================================================================
              SECTION 8B: SEO & IMAGE METADATA AUTOMATION ENGINE
             ===================================================================== */}
          {activeTab === 'seo' && (
            <div className="space-y-6">
              {(() => {
                const liveSeo =
                  seoConfig ||
                  generateCatalogSeoSnapshot(
                    products,
                    categories,
                    siteBanners,
                    seoKeywordsDraft
                  );
                return (
                  <>
                    <div className="bg-[#18181C] border border-zinc-800 rounded-2xl p-6 space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
                        <div>
                          <div className="flex items-center gap-2">
                            <Globe className="w-5 h-5 text-white" />
                            <h1 className="font-display text-lg sm:text-xl font-bold uppercase tracking-wider text-white">
                              Automated Website &amp; Image SEO Engine
                            </h1>
                          </div>
                          <p className="text-xs text-zinc-400 mt-1 max-w-2xl">
                            Click the button on the right anytime you add or
                            edit products, categories, banners, or SEO keywords
                            to automatically regenerate all search engine
                            titles, descriptions, luxury fashion keywords,
                            Schema.org Product JSON-LD, and Google Image{' '}
                            <code className="text-zinc-200">alt</code> metadata
                            across <strong className="text-white">samoweave.com</strong>.
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={seoRefreshing}
                          onClick={async () => {
                            setSeoRefreshing(true);
                            try {
                              if (onRefreshSeoMetadata) {
                                await onRefreshSeoMetadata(seoKeywordsDraft);
                              }
                              setSeoKeywordsDirty(false);
                              setItemFeedback(
                                `✓ Updated Website SEO & Image Metadata (${seoKeywordsDraft.length} active keywords) for ${products.length} products, ${categories.length} categories, and ${liveSeo.indexedImagesCount} images!`
                              );
                            } finally {
                              setSeoRefreshing(false);
                            }
                          }}
                          className="px-5 py-3 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer shadow-md shrink-0 disabled:opacity-60"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>
                            {seoRefreshing
                              ? 'Updating All SEO & Image Tags...'
                              : 'Update Website SEO & Image Metadata'}
                          </span>
                        </button>
                      </div>

                      {/* SEO Metrics Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-4">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                            Indexed Products (JSON-LD)
                          </div>
                          <div className="text-2xl font-mono-tabular font-bold text-white mt-1">
                            {liveSeo.indexedProductsCount}
                          </div>
                          <div className="text-[11px] text-emerald-400 mt-1">
                            ✓ Rich Product &amp; Price Schema Active
                          </div>
                        </div>

                        <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-4">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                            Indexed Categories (Women &amp; Kids)
                          </div>
                          <div className="text-2xl font-mono-tabular font-bold text-white mt-1">
                            {liveSeo.indexedCategoriesCount}
                          </div>
                          <div className="text-[11px] text-emerald-400 mt-1">
                            ✓ Dynamic Route &amp; Category Titles
                          </div>
                        </div>

                        <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-4">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                            Optimized Product &amp; Banner Images
                          </div>
                          <div className="text-2xl font-mono-tabular font-bold text-white mt-1">
                            {liveSeo.indexedImagesCount}
                          </div>
                          <div className="text-[11px] text-emerald-400 mt-1">
                            ✓ Google Image Search Alt &amp; Title Tags
                          </div>
                        </div>

                        <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-4">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                            Last Full SEO Sync
                          </div>
                          <div className="text-xs font-mono-tabular font-bold text-white mt-2">
                            {new Date(liveSeo.lastUpdatedAt).toLocaleString()}
                          </div>
                          <div className="text-[11px] text-zinc-400 mt-1">
                            Auto-updates on product/category changes
                          </div>
                        </div>
                      </div>

                      {/* Active Luxury Fashion Keywords (Editable: Add & Delete) */}
                      <div className="space-y-3 pt-2 border-t border-zinc-800/80">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold uppercase tracking-wider text-white">
                              Active Luxury Fashion Search Keywords ({seoKeywordsDraft.length})
                            </div>
                            <p className="text-[11px] text-zinc-400 mt-0.5">
                              Add new search keywords/phrases or delete existing ones. Changes are saved and applied across all pages when you click &ldquo;Update Website SEO &amp; Image Metadata&rdquo;.
                            </p>
                          </div>
                          {seoKeywordsDirty && (
                            <span className="px-2.5 py-1 rounded bg-amber-950/80 border border-amber-700/70 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                              Ready to Sync on Next SEO Update
                            </span>
                          )}
                        </div>

                        {/* Add Keyword Form */}
                        <div className="flex flex-col sm:flex-row gap-2 max-w-xl">
                          <input
                            type="text"
                            value={newSeoKeywordInput}
                            onChange={(e) => setNewSeoKeywordInput(e.target.value)}
                            onKeyDown={async (e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const trimmed = newSeoKeywordInput.trim();
                                if (!trimmed) return;
                                const exists = seoKeywordsDraft.some(
                                  (k) => k.toLowerCase() === trimmed.toLowerCase()
                                );
                                if (exists) {
                                  setNewSeoKeywordInput('');
                                  return;
                                }
                                seoUserEditedRef.current = true;
                                const nextKeywords = [...seoKeywordsDraft, trimmed];
                                setSeoKeywordsDraft(nextKeywords);
                                setNewSeoKeywordInput('');
                                setSeoKeywordsDirty(true);
                                if (onRefreshSeoMetadata) {
                                  await onRefreshSeoMetadata(nextKeywords);
                                }
                              }
                            }}
                            placeholder="Add a keyword or phrase (e.g., bespoke leather coat)..."
                            aria-label="Add a luxury fashion SEO keyword"
                            className="flex-1 px-3.5 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white placeholder:text-zinc-500 focus:border-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              const trimmed = newSeoKeywordInput.trim();
                              if (!trimmed) return;
                              const exists = seoKeywordsDraft.some(
                                (k) => k.toLowerCase() === trimmed.toLowerCase()
                              );
                              if (exists) {
                                setNewSeoKeywordInput('');
                                return;
                              }
                              seoUserEditedRef.current = true;
                              const nextKeywords = [...seoKeywordsDraft, trimmed];
                              setSeoKeywordsDraft(nextKeywords);
                              setNewSeoKeywordInput('');
                              setSeoKeywordsDirty(true);
                              if (onRefreshSeoMetadata) {
                                await onRefreshSeoMetadata(nextKeywords);
                              }
                              setItemFeedback(`✓ Added SEO keyword "${trimmed}"`);
                            }}
                            className="px-4 py-2 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-bold uppercase tracking-wider cursor-pointer shrink-0 transition-colors"
                          >
                            + Add Keyword
                          </button>
                        </div>

                        {/* Keyword Chips with Delete Buttons */}
                        <div className="flex flex-wrap gap-1.5">
                          {seoKeywordsDraft.map((kw) => (
                            <span
                              key={kw}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-200"
                            >
                              <span>{kw}</span>
                              <button
                                type="button"
                                onClick={async () => {
                                  seoUserEditedRef.current = true;
                                  const nextKeywords = seoKeywordsDraft.filter(
                                    (item) => item !== kw
                                  );
                                  setSeoKeywordsDraft(nextKeywords);
                                  setSeoKeywordsDirty(true);
                                  if (onRefreshSeoMetadata) {
                                    await onRefreshSeoMetadata(nextKeywords);
                                  }
                                  setItemFeedback(`Removed SEO keyword "${kw}"`);
                                }}
                                aria-label={`Delete keyword ${kw}`}
                                title={`Remove "${kw}"`}
                                className="text-zinc-400 hover:text-red-400 font-bold leading-none px-0.5 cursor-pointer transition-colors"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Preview of Auto-Generated Product & Image SEO Metadata */}
                    <div className="bg-[#18181C] border border-zinc-800 rounded-2xl p-6 space-y-4">
                      <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                        Live Auto-Generated Product &amp; Image SEO Tags (
                        {products.length})
                      </h2>
                      <div className="divide-y divide-zinc-800 max-h-[460px] overflow-y-auto pr-1">
                        {products.map((prod) => {
                          const pSeo = liveSeo.productSeoMap?.[prod.id];
                          return (
                            <div key={prod.id} className="py-3.5 space-y-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-white">
                                  {pSeo?.title || prod.name}
                                </span>
                                <span className="text-[10px] font-mono-tabular text-zinc-400">
                                  samoweave.com
                                  {pSeo?.canonicalPath ||
                                    `/${prod.department}?product=${prod.id}`}
                                </span>
                              </div>
                              <p className="text-[11px] text-zinc-400">
                                {pSeo?.description || prod.description}
                              </p>
                              <div className="text-[10px] text-emerald-400 font-mono-tabular">
                                Image Alt:{' '}
                                <span className="text-zinc-300">
                                  {pSeo?.imageAlt || prod.name}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          )}

          {/* =====================================================================
              SECTION 9: ADMIN ACCESS & CLOUDFLARE / FIREBASE GUIDE
             ===================================================================== */}
          {activeTab === 'admins' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 bg-[#18181C] border border-zinc-800 rounded-2xl p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white">
                    Grant Admin Access by Gmail
                  </h2>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Primary access is verified securely against the Firebase admin directory and the AI Studio owner session. Add trusted team members by their Gmail address below.
                  </p>

                  {adminFeedback && (
                    <div className="p-3 rounded-xl bg-white text-zinc-950 text-xs font-semibold">
                      {adminFeedback}
                    </div>
                  )}

                  <form onSubmit={handleAddAdminSubmit} className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                        Team Member Gmail Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={newAdminGmail}
                        onChange={(e) => setNewAdminGmail(e.target.value)}
                        placeholder="manager@gmail.com"
                        className="w-full px-3 py-2.5 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-3 px-4 rounded-xl bg-white text-zinc-950 text-xs font-bold uppercase tracking-wider hover:bg-zinc-200 cursor-pointer"
                    >
                      + Authorize Gmail Admin
                    </button>
                  </form>
                </div>

                <div className="lg:col-span-7 bg-[#18181C] border border-zinc-800 rounded-2xl p-6">
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white pb-3 border-b border-zinc-800">
                    Authorized Admin Directory ({admins.length})
                  </h3>
                  <div className="divide-y divide-zinc-800 mt-2">
                    {admins.map((adm) => {
                      const isSuper =
                        adm.isProtectedOwner === true ||
                        adm.role === 'superadmin';
                      return (
                        <div
                          key={adm.email}
                          className="py-3.5 flex items-center justify-between gap-4"
                        >
                          <div>
                            <div className="text-xs font-bold text-white">
                              {adm.email}
                            </div>
                            <div className="text-[11px] text-zinc-400">
                              Added by: {adm.addedBy}
                            </div>
                          </div>
                          {isSuper ? (
                            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                              Protected Owner
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setAdminConfirmAction({
                                  title: 'Are you sure you want to remove this admin?',
                                  description: `You are about to revoke Admin Dashboard access for ${adm.email}.`,
                                  confirmLabel: 'Yes, Remove Admin',
                                  onConfirm: () =>
                                    onRemoveAdminByEmail(adm.email),
                                })
                              }
                              aria-label={`Remove admin ${adm.email}`}
                              className="p-2 rounded-lg text-zinc-400 hover:text-red-400 border border-zinc-800 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Store Catalog Export Card */}
              <div className="bg-[#18181C] border border-zinc-800 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                    SAMO Store Catalog Backup
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    Export a complete JSON snapshot of your catalog, banners,
                    categories, and orders at any time.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportCloudflareJson}
                  className="px-4 py-2.5 rounded-xl bg-white text-zinc-950 text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Export Catalog JSON</span>
                </button>
              </div>
            </div>
          )}

          {/* =====================================================================
              SECTION 10: SIZE GUIDES MANAGEMENT (CENTIMETERS CM ONLY)
             ===================================================================== */}
          {activeTab === 'size_guides' && (
            <div className="space-y-6">
              {/* Top Section Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
                    <Ruler className="w-5 h-5 text-white" />
                    <span>Size Guides Management</span>
                  </h1>
                  <p className="text-xs text-zinc-400 mt-1">
                    Control precision Samo sizing charts (Centimeters · cm), manage live product modal visibility, and customize fit notes.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetToDefaults}
                    className="px-3.5 py-2 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-zinc-500 text-zinc-300 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset to Defaults</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (onUpdateSizeGuideConfig) {
                        onUpdateSizeGuideConfig(currentSizeConfig);
                      }
                      setSizeGuideFeedback('✓ All Size Guide updates saved and synchronized.');
                      setTimeout(() => setSizeGuideFeedback(''), 4000);
                    }}
                    className="px-4 py-2 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save Changes</span>
                  </button>
                </div>
              </div>

              {sizeGuideFeedback && (
                <div className="p-3.5 rounded-xl bg-emerald-950/80 border border-emerald-700 text-xs text-emerald-200 font-semibold flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{sizeGuideFeedback}</span>
                </div>
              )}

              {/* Master Live Switch & Per-Guide Switches Card */}
              <div className="bg-[#18181C] border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-800">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                        Live Website Size Guides
                      </h2>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono-tabular font-bold uppercase tracking-wider ${
                          currentSizeConfig.masterEnabled
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                            : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                        }`}
                      >
                        {currentSizeConfig.masterEnabled ? 'Active in Boutique' : 'Disabled / Hidden'}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400">
                      When enabled, luxury "Size Guide" ruler buttons appear on website product popups and category drawers.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleMasterSizeGuide}
                    className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                      currentSizeConfig.masterEnabled
                        ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                        : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                    }`}
                  >
                    {currentSizeConfig.masterEnabled ? 'Turn OFF Master' : 'Turn ON Master'}
                  </button>
                </div>

                {/* Sub-Guide Toggles */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                  <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-white uppercase tracking-wider">
                        Tops, Jackets & Coats
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        Guide A (tops_guide)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleGuide('topsGuideEnabled')}
                      className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                        currentSizeConfig.topsGuideEnabled
                          ? 'bg-white text-zinc-950'
                          : 'bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      {currentSizeConfig.topsGuideEnabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>

                  <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-white uppercase tracking-wider">
                        Trousers & Denim
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        Guide B (trousers_guide)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleGuide('trousersGuideEnabled')}
                      className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                        currentSizeConfig.trousersGuideEnabled
                          ? 'bg-white text-zinc-950'
                          : 'bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      {currentSizeConfig.trousersGuideEnabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>

                  <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-white uppercase tracking-wider">
                        Samo Fit Note
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        Editorial fit advisory box
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleGuide('fitNoteEnabled')}
                      className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                        currentSizeConfig.fitNoteEnabled
                          ? 'bg-white text-zinc-950'
                          : 'bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      {currentSizeConfig.fitNoteEnabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Sub Tabs: Guide A | Guide B | Fit Note */}
              <div className="bg-[#18181C] border border-zinc-800 rounded-2xl overflow-hidden shadow-sm">
                <div className="flex border-b border-zinc-800 bg-zinc-900/60 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setActiveSizeGuideSubTab('tops_guide')}
                    className={`py-3.5 px-5 text-xs font-bold uppercase tracking-wider border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                      activeSizeGuideSubTab === 'tops_guide'
                        ? 'border-white text-white bg-zinc-800/60'
                        : 'border-transparent text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Tops, Jackets & Coats Chart
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSizeGuideSubTab('trousers_guide')}
                    className={`py-3.5 px-5 text-xs font-bold uppercase tracking-wider border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                      activeSizeGuideSubTab === 'trousers_guide'
                        ? 'border-white text-white bg-zinc-800/60'
                        : 'border-transparent text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Trousers & Denim Chart
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSizeGuideSubTab('fit_note')}
                    className={`py-3.5 px-5 text-xs font-bold uppercase tracking-wider border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                      activeSizeGuideSubTab === 'fit_note'
                        ? 'border-white text-white bg-zinc-800/60'
                        : 'border-transparent text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Samo Fit Note
                  </button>
                </div>

                <div className="p-5 sm:p-6 space-y-6">
                  {/* Mode: Table Editor (tops_guide or trousers_guide) */}
                  {(activeSizeGuideSubTab === 'tops_guide' ||
                    activeSizeGuideSubTab === 'trousers_guide') && (() => {
                    const guideId = activeSizeGuideSubTab;
                    const table = currentSizeConfig.tables[guideId];
                    if (!table) return null;

                    return (
                      <div className="space-y-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex-1 max-w-md">
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                              Chart Display Title
                            </label>
                            <input
                              type="text"
                              value={table.title ?? ''}
                              onChange={(e) =>
                                handleUpdateTableTitle(guideId, e.target.value)
                              }
                              className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white font-semibold"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleAddTableRow(guideId)}
                              className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Row</span>
                            </button>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                placeholder="New Column name..."
                                value={newColumnInput}
                                onChange={(e) => setNewColumnInput(e.target.value)}
                                className="px-2.5 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white w-40"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleAddTableColumn(guideId, newColumnInput)
                                }
                                disabled={!newColumnInput.trim()}
                                className="px-3 py-2 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 disabled:opacity-40 text-xs font-bold uppercase tracking-wider cursor-pointer"
                              >
                                + Add Col
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Interactive Table Grid */}
                        <div className="border border-zinc-800 rounded-xl overflow-x-auto">
                          <table className="w-full text-left border-collapse min-w-[640px]">
                            <thead>
                              <tr className="bg-zinc-900/90 border-b border-zinc-800">
                                {table.columns.map((colName, cIdx) => (
                                  <th
                                    key={cIdx}
                                    className="p-2 border-r border-zinc-800 last:border-r-0"
                                  >
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="text"
                                        value={colName ?? ''}
                                        onChange={(e) =>
                                          handleUpdateColumnName(
                                            guideId,
                                            cIdx,
                                            e.target.value
                                          )
                                        }
                                        className="w-full px-2 py-1 text-[11px] font-bold uppercase bg-zinc-800/80 border border-transparent focus:border-zinc-500 rounded text-zinc-100 text-center"
                                      />
                                      {table.columns.length > 2 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleDeleteTableColumn(
                                              guideId,
                                              cIdx
                                            )
                                          }
                                          title={`Delete column ${colName}`}
                                          className="p-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                                        >
                                          <X className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  </th>
                                ))}
                                <th className="p-2 w-12 text-center text-[10px] text-zinc-500 uppercase">
                                  Action
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-800/70 bg-[#141417]">
                              {table.rows.map((row, rIdx) => (
                                <tr key={rIdx} className="hover:bg-zinc-900/40">
                                  {row.map((cellVal, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className="p-1.5 border-r border-zinc-800 last:border-r-0"
                                    >
                                      <input
                                        type="text"
                                        value={cellVal ?? ''}
                                        onChange={(e) =>
                                          handleUpdateTableCell(
                                            guideId,
                                            rIdx,
                                            cIdx,
                                            e.target.value
                                          )
                                        }
                                        className="w-full px-2 py-1.5 text-xs font-mono-tabular bg-zinc-900/90 border border-zinc-800 focus:border-zinc-500 rounded text-white text-center"
                                      />
                                    </td>
                                  ))}
                                  <td className="p-1.5 text-center">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDeleteTableRow(guideId, rIdx)
                                      }
                                      title="Delete row"
                                      disabled={table.rows.length <= 1}
                                      className="p-1.5 text-zinc-500 hover:text-red-400 disabled:opacity-20 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 mx-auto" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-zinc-500">
                          <span>
                            Tip: All cell measurements are in Centimeters (cm) only. Text values and ranges like "80–84 cm" or "27 / 28" are fully supported.
                          </span>
                          <span>
                            {table.rows.length} rows · {table.columns.length} columns
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Mode: Samo Fit Note Editor */}
                  {activeSizeGuideSubTab === 'fit_note' && (
                    <div className="space-y-5">
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                          Fit Note Header Title
                        </label>
                        <input
                          type="text"
                          value={currentSizeConfig.fitNoteTitle ?? ''}
                          onChange={(e) =>
                            handleUpdateCurrentSizeConfig(
                              {
                                ...currentSizeConfig,
                                fitNoteTitle: e.target.value,
                              },
                              'Size Guide updated.',
                              false
                            )
                          }
                          placeholder="SAMO FIT NOTE"
                          className="w-full px-3 py-2.5 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white font-semibold"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                          Fit Advisory Body Text
                        </label>
                        <textarea
                          rows={4}
                          value={currentSizeConfig.fitNoteText ?? ''}
                          onChange={(e) =>
                            handleUpdateCurrentSizeConfig(
                              {
                                ...currentSizeConfig,
                                fitNoteText: e.target.value,
                              },
                              'Size Guide updated.',
                              false
                            )
                          }
                          placeholder="Enter Samo fit advisory text..."
                          className="w-full px-3 py-2.5 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white leading-relaxed"
                        />
                      </div>

                      {/* Live Samo Preview */}
                      <div className="pt-2">
                        <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 mb-2">
                          Live Boutique Pop-up Preview:
                        </div>
                        <div
                          className="border border-[#1A1A1A] p-4 bg-[#FBFBFA] space-y-1.5 rounded-none"
                          style={{ borderRadius: '0px' }}
                        >
                          <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#1A1A1A] flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 bg-[#4A080C] shrink-0" />
                            <span>
                              {currentSizeConfig.fitNoteTitle || 'SAMO FIT NOTE'}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-800 leading-relaxed font-sans">
                            {currentSizeConfig.fitNoteText}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION BAR (Optimized for iPhone & Android Thumb Reach) */}
      <nav
        aria-label="Mobile Admin Bottom Bar"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#141417]/95 backdrop-blur-md border-t border-zinc-800 grid grid-cols-5 min-h-[4rem] pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom,0px))] px-1"
      >
        {(
          [
            {
              id: 'dashboard' as AdminSectionTab,
              label: 'Dashboard',
              icon: <LayoutDashboard className="w-4 h-4" />,
            },
            {
              id: 'items' as AdminSectionTab,
              label: 'Products',
              icon: <Package className="w-4 h-4" />,
            },
            {
              id: 'categories' as AdminSectionTab,
              label: 'Categories',
              icon: <FolderTree className="w-4 h-4" />,
            },
            {
              id: 'banners' as AdminSectionTab,
              label: 'Banners',
              icon: <Film className="w-4 h-4" />,
            },
            {
              id: 'orders' as AdminSectionTab,
              label: 'Orders',
              icon: <ShoppingBag className="w-4 h-4" />,
            },
          ] as const
        ).map((mTab) => {
          const active = activeTab === mTab.id;
          return (
            <button
              key={mTab.id}
              type="button"
              onClick={() => handleSelectNav(mTab.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {mTab.icon}
              <span className="truncate max-w-full px-1">{mTab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* =========================================================================
          POP-UP MODAL 1: DELETE ITEM CONFIRMATION ("Are you sure you want to delete?")
         ========================================================================= */}
      {productPendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-[#18181C] border border-zinc-700 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-red-950/80 border border-red-800 text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3
                  id="delete-confirm-title"
                  className="text-base font-bold text-white"
                >
                  Are you sure you want to delete this item?
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  You are about to permanently remove{' '}
                  <strong className="text-white">
                    {productPendingDelete.name}
                  </strong>{' '}
                  ({productPendingDelete.department} ·{' '}
                  {productPendingDelete.category}) from the SAMO storefront and
                  permanently delete its uploaded images from storage.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setProductPendingDelete(null)}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = productPendingDelete;
                  setProductPendingDelete(null);
                  if (editingProductId === target.id) {
                    if (draftUploadedR2Urls.length > 0) {
                      deleteMediaFromR2(draftUploadedR2Urls).catch(() => {});
                      setDraftUploadedR2Urls([]);
                    }
                    setEditingProductId(null);
                  }
                  await onDeleteProduct(target.id);
                }}
                className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Yes, Delete Item
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          POP-UP MODAL 1B: DELETE SINGLE IMAGE CONFIRMATION ("Are you sure?")
         ========================================================================= */}
      {imagePendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-image-confirm-title"
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-[#18181C] border border-zinc-700 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-red-950/80 border border-red-800 text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h3
                  id="delete-image-confirm-title"
                  className="text-base font-bold text-white"
                >
                  Are you sure you want to delete this image?
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  {imagePendingDelete.skipImmediateR2Delete ? (
                    <>
                      You are about to remove{' '}
                      <strong className="text-white">
                        {imagePendingDelete.label}
                      </strong>{' '}
                      from this item. The image file will be permanently deleted
                      from storage when you confirm{' '}
                      <strong className="text-white">Save Product</strong>.
                    </>
                  ) : (
                    <>
                      You are about to remove{' '}
                      <strong className="text-white">
                        {imagePendingDelete.label}
                      </strong>{' '}
                      from this item and permanently delete the image file.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setImagePendingDelete(null)}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = imagePendingDelete;
                  setImagePendingDelete(null);
                  if (!target.skipImmediateR2Delete) {
                    await deleteMediaFromR2(target.imageUrl);
                  }
                  await target.onConfirm();
                }}
                className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Yes, Delete Image
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          POP-UP MODAL 1B-VIDEO: DELETE VIDEO CONFIRMATION ("Are you sure?")
         ========================================================================= */}
      {videoPendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-video-confirm-title"
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-[#18181C] border border-zinc-700 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-red-950/80 border border-red-800 text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h3
                  id="delete-video-confirm-title"
                  className="text-base font-bold text-white"
                >
                  Are you sure you want to delete this video?
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  You are about to delete{' '}
                  <strong className="text-white">
                    {videoPendingDelete.label}
                  </strong>
                  . {videoPendingDelete.description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setVideoPendingDelete(null)}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = videoPendingDelete;
                  setVideoPendingDelete(null);
                  await target.onConfirm();
                }}
                className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Yes, Delete Video
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          POP-UP MODAL 1B-GENERIC: REUSABLE ADMIN DESTRUCTIVE CONFIRMATION MODAL
         ========================================================================= */}
      <AdminConfirmModal
        isOpen={Boolean(adminConfirmAction)}
        title={adminConfirmAction?.title || ''}
        description={adminConfirmAction?.description || ''}
        confirmLabel={adminConfirmAction?.confirmLabel || 'Yes, Delete'}
        onCancel={() => setAdminConfirmAction(null)}
        onConfirm={async () => {
          if (!adminConfirmAction) return;
          const fn = adminConfirmAction.onConfirm;
          setAdminConfirmAction(null);
          await fn();
        }}
      />

      {/* =========================================================================
          POP-UP MODAL 1C: DELETE MATERIAL CONFIRMATION ("Are you sure?")
         ========================================================================= */}
      {materialPendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-material-confirm-title"
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-[#18181C] border border-zinc-700 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-red-950/80 border border-red-800 text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h3
                  id="delete-material-confirm-title"
                  className="text-base font-bold text-white"
                >
                  Are you sure you want to delete this material?
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  You are about to remove{' '}
                  <strong className="text-white">
                    &quot;{materialPendingDelete}&quot;
                  </strong>{' '}
                  from the materials list. Existing items that already use it
                  keep their saved material until edited.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setMaterialPendingDelete(null)}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = materialPendingDelete;
                  setMaterialPendingDelete(null);
                  const targetLower = target.trim().toLowerCase();
                  setSelectedMaterials((prev) =>
                    prev.filter((m) => m.trim().toLowerCase() !== targetLower)
                  );
                  if (editingProductDraft) {
                    const currentMats = editingProductDraft.materials || [];
                    if (
                      currentMats.some(
                        (m) => m.trim().toLowerCase() === targetLower
                      )
                    ) {
                      setEditMaterialsOpen(true);
                      handleUpdateDraftProductMeta(editingProductDraft.id, {
                        materials: currentMats.filter(
                          (m) => m.trim().toLowerCase() !== targetLower
                        ),
                      });
                    }
                  }
                  if (onDeleteMaterial) {
                    await onDeleteMaterial(target);
                  }
                }}
                className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Yes, Delete Material
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          POP-UP MODAL 1C-PROMO: DELETE PROMO CODE CONFIRMATION ("Are you sure?")
         ========================================================================= */}
      {promoPendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-promo-confirm-title"
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-[#18181C] border border-zinc-700 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-red-950/80 border border-red-800 text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h3
                  id="delete-promo-confirm-title"
                  className="text-base font-bold text-white"
                >
                  Are you sure you want to delete this promo code?
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  You are about to permanently remove promo code{' '}
                  <strong className="text-white font-mono-tabular">
                    {promoPendingDelete.code}
                  </strong>{' '}
                  (
                  {promoPendingDelete.discountType === 'percentage'
                    ? `${promoPendingDelete.discountValue}% Off`
                    : `$${promoPendingDelete.discountValue.toLocaleString()} Off`}
                  ) from the SAMO store.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setPromoPendingDelete(null)}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = promoPendingDelete;
                  setPromoPendingDelete(null);
                  await onDeletePromoCode(target.id);
                }}
                className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Yes, Delete Promo Code
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          POP-UP MODAL 1D: SAVE PRODUCT CONFIRMATION ("Are you sure you want to save?")
         ========================================================================= */}
      {productPendingSave && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-product-confirm-title"
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-[#18181C] border border-zinc-700 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-emerald-950/80 border border-emerald-800 text-emerald-400 flex items-center justify-center shrink-0">
                <Check className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h3
                  id="save-product-confirm-title"
                  className="text-base font-bold text-white"
                >
                  Are you sure you want to save these changes?
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  You are about to publish your updates to{' '}
                  <strong className="text-white">
                    {productPendingSave.name}
                  </strong>{' '}
                  ({productPendingSave.department.toUpperCase()} ·{' '}
                  {productPendingSave.category}) on the live SAMO storefront and
                  clean up any deleted or replaced photos from storage.
                </p>
              </div>
            </div>

            {saveProductModalError && (
              <div className="p-3 rounded-xl bg-red-950/90 border border-red-800 text-red-200 text-xs leading-relaxed">
                ⚠ {saveProductModalError}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-800">
              <button
                type="button"
                disabled={isSavingProduct}
                onClick={() => {
                  setSaveProductModalError('');
                  setProductPendingSave(null);
                }}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-zinc-200 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSavingProduct}
                onClick={async () => {
                  const target = productPendingSave;
                  await handleConfirmSaveProduct(target);
                }}
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-60 text-zinc-950 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                {isSavingProduct ? 'Saving...' : 'Yes, Save Product'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          POP-UP MODAL 1E: DISCARD UNSAVED CHANGES CONFIRMATION ("Are you sure?")
         ========================================================================= */}
      {discardDraftConfirmOpen && editingProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="discard-draft-confirm-title"
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-[#18181C] border border-zinc-700 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-amber-950/80 border border-amber-800 text-amber-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h3
                  id="discard-draft-confirm-title"
                  className="text-base font-bold text-white"
                >
                  Discard unsaved changes?
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  You have unsaved changes on{' '}
                  <strong className="text-white">{editingProduct.name}</strong>.
                  If you close now, your edits will not be saved to the live
                  website.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setDiscardDraftConfirmOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={async () => {
                  await handleConfirmDiscardDraftChanges();
                }}
                className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Yes, Discard Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          POP-UP MODAL 1C: DELETE CATEGORY CONFIRMATION ("Are you sure?")
         ========================================================================= */}
      {categoryPendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-cat-confirm-title"
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-[#18181C] border border-zinc-700 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-red-950/80 border border-red-800 text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3
                  id="delete-cat-confirm-title"
                  className="text-base font-bold text-white"
                >
                  Are you sure you want to delete this category?
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  You are about to remove the{' '}
                  <strong className="text-white">
                    {categoryPendingDelete.name}
                  </strong>{' '}
                  ({categoryPendingDelete.department.toUpperCase()}) category
                  section.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setCategoryPendingDelete(null)}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = categoryPendingDelete;
                  setCategoryPendingDelete(null);
                  await onDeleteCategory(target.id);
                }}
                className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Yes, Delete Category
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          POP-UP MODAL 2A: EDIT CATEGORY SECTION NAME MODAL
         ========================================================================= */}
      {editingCategory && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-category-modal-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-[#18181C] border border-zinc-700 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl my-auto">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h2
                  id="edit-category-modal-title"
                  className="font-display text-base font-bold uppercase tracking-wider text-white"
                >
                  Edit Category Section Name
                </h2>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  {editingCategory.department.toUpperCase()} Department ·
                  Updates category section &amp; all linked items
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                aria-label="Close Edit Category Modal"
                className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const clean = editCatName.trim();
                if (!clean) return;
                const parsedOrder = Number(editCatOrderInput.trim());
                const validOrder =
                  editCatOrderInput.trim() !== '' &&
                  Number.isFinite(parsedOrder) &&
                  parsedOrder > 0
                    ? Math.round(parsedOrder * 100) / 100
                    : editingCategory.sortOrder;
                await onUpdateCategory(
                  editingCategory.id,
                  clean,
                  editCatDesc.trim(),
                  validOrder,
                  editCatSizeGuides
                );
                setCatFeedback(
                  `Updated category "${clean}"${
                    validOrder ? ` (Order #${validOrder})` : ''
                  }.`
                );
                setEditingCategory(null);
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                    Category Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editCatName}
                    onChange={(e) => setEditCatName(e.target.value)}
                    placeholder="Enter new category section name..."
                    className="w-full px-3 py-2.5 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                    Order # (or 1.5)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.1"
                    value={editCatOrderInput}
                    onChange={(e) => setEditCatOrderInput(e.target.value)}
                    placeholder="E.g. 1, 2, 1.5"
                    className="w-full px-3 py-2.5 text-xs font-mono-tabular bg-zinc-900 border border-zinc-700 rounded-lg text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editCatDesc}
                  onChange={(e) => setEditCatDesc(e.target.value)}
                  placeholder="Editorial description..."
                  className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1.5">
                  Assigned Size Guides
                </label>
                <div className="space-y-2 bg-zinc-900/80 border border-zinc-700/80 rounded-lg p-3">
                  <label className="flex items-center gap-2.5 text-xs text-zinc-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editCatSizeGuides.includes('tops_guide')}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setEditCatSizeGuides((prev) =>
                          checked
                            ? Array.from(new Set([...prev, 'tops_guide']))
                            : prev.filter((id) => id !== 'tops_guide')
                        );
                      }}
                      className="rounded border-zinc-600 text-red-600 focus:ring-0 focus:ring-offset-0"
                    />
                    <span>Tops, Jackets & Coats Size Guide (tops_guide)</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-xs text-zinc-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editCatSizeGuides.includes('trousers_guide')}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setEditCatSizeGuides((prev) =>
                          checked
                            ? Array.from(new Set([...prev, 'trousers_guide']))
                            : prev.filter((id) => id !== 'trousers_guide')
                        );
                      }}
                      className="rounded border-zinc-600 text-red-600 focus:ring-0 focus:ring-offset-0"
                    />
                    <span>Trousers & Denim Size Guide (trousers_guide)</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCategory(null)}
                  className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-white text-zinc-950 text-xs font-bold uppercase tracking-wider hover:bg-zinc-200 cursor-pointer"
                >
                  Save Category
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          POP-UP MODAL 2B: ADD NEW CATEGORY MODAL
         ========================================================================= */}
      {isAddCategoryModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-category-modal-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-[#18181C] border border-zinc-700 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl my-auto">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h2
                id="add-category-modal-title"
                className="font-display text-base font-bold uppercase tracking-wider text-white"
              >
                Add New Category
              </h2>
              <button
                type="button"
                onClick={() => setIsAddCategoryModalOpen(false)}
                aria-label="Close Add Category Modal"
                className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCategorySubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                    Main Department *
                  </label>
                  <select
                    value={newCatDept}
                    onChange={(e) => {
                      const dept = e.target.value as Department;
                      setNewCatDept(dept);
                      const nextOrder =
                        getCategoriesByDepartment(categories, dept).length + 1;
                      setNewCatOrderInput(String(nextOrder));
                    }}
                    className="w-full px-3 py-2.5 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white"
                  >
                    <option value="women">Women</option>
                    <option value="kids">Kids</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                    Website Order # (or 1.5, 2.5)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.1"
                    value={newCatOrderInput}
                    onChange={(e) => setNewCatOrderInput(e.target.value)}
                    placeholder={`Default: ${
                      getCategoriesByDepartment(categories, newCatDept).length +
                      1
                    } (or 1.5, 2.5)`}
                    className="w-full px-3 py-2.5 text-xs font-mono-tabular bg-zinc-900 border border-zinc-700 rounded-lg text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                  Category Name *
                </label>
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="E.g. Eyewear, Boots, Knitwear..."
                  className="w-full px-3 py-2.5 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Editorial description..."
                  className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1.5">
                  Assigned Size Guides
                </label>
                <div className="space-y-2 bg-zinc-900/80 border border-zinc-700/80 rounded-lg p-3">
                  <label className="flex items-center gap-2.5 text-xs text-zinc-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={newCatSizeGuides.includes('tops_guide')}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setNewCatSizeGuides((prev) =>
                          checked
                            ? Array.from(new Set([...prev, 'tops_guide']))
                            : prev.filter((id) => id !== 'tops_guide')
                        );
                      }}
                      className="rounded border-zinc-600 text-red-600 focus:ring-0 focus:ring-offset-0"
                    />
                    <span>Tops, Jackets & Coats Size Guide (tops_guide)</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-xs text-zinc-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={newCatSizeGuides.includes('trousers_guide')}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setNewCatSizeGuides((prev) =>
                          checked
                            ? Array.from(new Set([...prev, 'trousers_guide']))
                            : prev.filter((id) => id !== 'trousers_guide')
                        );
                      }}
                      className="rounded border-zinc-600 text-red-600 focus:ring-0 focus:ring-offset-0"
                    />
                    <span>Trousers & Denim Size Guide (trousers_guide)</span>
                  </label>
                </div>
              </div>

              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Note: Your new category will immediately include the full
                in-feed banner controls (Upload/Replace Photo, Show after 2/4/6/8
                products, and Delete Banner) in the Categories tab.
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddCategoryModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-white text-zinc-950 text-xs font-bold uppercase tracking-wider hover:bg-zinc-200 cursor-pointer"
                >
                  + Add Category
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          POP-UP MODAL 3: EDIT EXISTING PRODUCT MODAL (Opened via Pencil Icon)
         ========================================================================= */}
      {editingProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-product-modal-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-6 overflow-y-auto"
        >
          <div className="bg-white text-zinc-950 border border-zinc-300 rounded-2xl max-w-2xl w-full p-3.5 sm:p-6 space-y-5 shadow-2xl my-auto max-h-[90dvh] [-webkit-overflow-scrolling:touch] overflow-y-auto overflow-x-hidden">
            <div className="flex items-start sm:items-center justify-between gap-2 border-b border-zinc-200 pb-3 sticky top-0 bg-white z-10">
              <div className="min-w-0">
                <h2
                  id="edit-product-modal-title"
                  className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wider text-zinc-950 break-words"
                >
                  Edit Product: {editingProduct.name}
                </h2>
                <p className="text-[11px] text-zinc-500">
                  {editingProduct.department.toUpperCase()} ·{' '}
                  {editingProduct.category} · {editingProduct.style}
                </p>
              </div>
              <button
                type="button"
                onClick={handleAttemptCloseEditProductModal}
                aria-label="Close Edit Product Modal"
                className="p-2 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(() => {
              const prod = editingProduct;
              const isEditingFullSet =
                prod.department === 'women' &&
                (Boolean(prod.isFullSet) ||
                  prod.category.trim().toLowerCase() === 'full set');
              const hasColors =
                Boolean(prod.hasColors) &&
                Array.isArray(prod.colorVariants) &&
                prod.colorVariants.length > 0;
              const editDeptCats = getCategoriesByDepartment(
                categories,
                prod.department
              );

              return (
                <div className="space-y-4 text-xs">
                  {/* Full Product Core Details Editor: Name, Price, Department, Category, Style, Description, Materials */}
                  <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-3.5">
                    <div className="font-bold uppercase tracking-wider text-zinc-900">
                      Product Name, Price, Category &amp; Details:
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                          Product Name *
                        </label>
                        <input
                          type="text"
                          value={prod.name}
                          onChange={(e) =>
                            handleUpdateDraftProductMeta(prod.id, {
                              name: e.target.value.toUpperCase(),
                            })
                          }
                          aria-label="Edit Product Name"
                          placeholder="Product Name"
                          className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-zinc-300 focus:border-zinc-950 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                          Garment (Ref Code)
                        </label>
                        <input
                          type="text"
                          value={
                            editProdGarmentInputs[prod.id] !== undefined
                              ? editProdGarmentInputs[prod.id]
                              : prod.garmentCode || ''
                          }
                          onChange={(e) => {
                            const rawVal = e.target.value;
                            setEditProdGarmentInputs((prev) => ({
                              ...prev,
                              [prod.id]: rawVal,
                            }));
                            handleUpdateDraftProductMeta(prod.id, {
                              garmentCode: cleanGarmentCode(rawVal),
                            });
                          }}
                          onBlur={() => {
                            const currentVal = editProdGarmentInputs[prod.id];
                            if (currentVal !== undefined) {
                              const cleaned = cleanGarmentCode(currentVal);
                              setEditProdGarmentInputs((prev) => ({
                                ...prev,
                                [prod.id]: cleaned,
                              }));
                              handleUpdateDraftProductMeta(prod.id, {
                                garmentCode: cleaned,
                              });
                            }
                          }}
                          aria-label="Edit Product Garment Code"
                          placeholder="e.g. W-2278 or F-6752"
                          className="w-full px-2.5 py-1.5 text-xs font-mono-tabular font-bold uppercase bg-white border border-zinc-300 focus:border-zinc-950 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                          Price (USD $) *
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={
                            editProdPriceInputs[prod.id] !== undefined
                              ? editProdPriceInputs[prod.id]
                              : String(prod.price)
                          }
                          onChange={(e) => {
                            const rawVal = e.target.value.replace(
                              /^0+(?=\d)/,
                              ''
                            );
                            setEditProdPriceInputs((prev) => ({
                              ...prev,
                              [prod.id]: rawVal,
                            }));
                            if (rawVal.trim() !== '') {
                              const parsed = Number(rawVal);
                              if (!Number.isNaN(parsed) && parsed > 0) {
                                handleUpdateDraftProductMeta(prod.id, {
                                  price: parsed,
                                });
                              }
                            }
                          }}
                          aria-label="Edit Product Price"
                          className="w-full px-2.5 py-1.5 text-xs font-mono-tabular font-bold bg-white border border-zinc-300 focus:border-zinc-950 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                          Department
                        </label>
                        <select
                          value={prod.department}
                          onChange={(e) => {
                            const nextDept = e.target.value as Department;
                            const nextDeptCats = getCategoriesByDepartment(
                              categories,
                              nextDept
                            );
                            const nextCat =
                              nextDeptCats[0]?.name || prod.category;
                            handleUpdateDraftProductMeta(prod.id, {
                              department: nextDept,
                              category: nextCat,
                              ...(nextDept === 'kids'
                                ? { isFullSet: false }
                                : {}),
                            });
                          }}
                          aria-label="Edit Product Department"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 uppercase"
                        >
                          <option value="women">Women</option>
                          <option value="kids">Kids</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                          Category Section
                        </label>
                        <select
                          value={prod.category}
                          onChange={(e) => {
                            const nextCat = e.target.value;
                            handleUpdateDraftProductMeta(prod.id, {
                              category: nextCat,
                              isFullSet:
                                prod.department === 'women' &&
                                nextCat.trim().toLowerCase() === 'full set',
                            });
                          }}
                          aria-label="Edit Product Category"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                        >
                          {editDeptCats.map((c) => (
                            <option key={c.id} value={c.name}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                          Aesthetic Style
                        </label>
                        <select
                          value={prod.style}
                          onChange={(e) =>
                            handleUpdateDraftProductMeta(prod.id, {
                              style: e.target.value as StyleType,
                            })
                          }
                          aria-label="Edit Product Style"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                        >
                          <option value="Classic">Classic</option>
                          <option value="Sport Chic">Sport Chic</option>
                          <option value="Fine Leather">Fine Leather</option>
                          <option value="Suede">Suede</option>
                          <option value="Fur">Fur</option>
                          <option value="Accessories">Accessories</option>
                        </select>
                      </div>
                    </div>

                    {/* Show in New Arrivals Checkbox (Keep in original category & toggle New Arrivals showcase) */}
                    <div className="p-3 bg-white border border-zinc-300 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label className="flex items-start sm:items-center gap-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(prod.isNewArrival)}
                          onChange={(e) =>
                            handleUpdateDraftProductMeta(prod.id, {
                              isNewArrival: e.target.checked,
                              featured: e.target.checked,
                              ...(e.target.checked
                                ? {}
                                : { showInHomeNewArrivals: false }),
                            })
                          }
                          className="w-4 h-4 mt-0.5 sm:mt-0 accent-zinc-950 cursor-pointer shrink-0"
                        />
                        <div>
                          <span className="block text-xs font-bold uppercase tracking-wider text-zinc-950">
                            Show in New Arrivals (
                            {prod.department === 'kids'
                              ? '/new-arrivals/kids'
                              : '/new-arrivals/women'}
                            )
                          </span>
                          <span className="block text-[11px] text-zinc-500">
                            Uncheck to remove this product from{' '}
                            {prod.department === 'kids'
                              ? 'New Arrival (Kids)'
                              : 'New Arrivals (Women)'}{' '}
                            while keeping it in its category ({prod.category}).
                          </span>
                        </div>
                      </label>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider self-start sm:self-center shrink-0 ${
                          prod.isNewArrival
                            ? 'bg-zinc-950 text-white'
                            : 'bg-zinc-100 text-zinc-500 border border-zinc-300'
                        }`}
                      >
                        {prod.isNewArrival ? 'In New Arrivals' : `${prod.category} Only`}
                      </span>
                    </div>

                    {/* Homepage Merchandising Controls: (1) Homepage New Arrivals Carousel + Order, (2) Women Section 2 Category Cover (1-per-category), (3) Homepage Bags Collection Carousel + Order */}
                    <div className="p-3.5 bg-white border border-zinc-300 rounded-lg space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-zinc-200 pb-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-950">
                          Homepage Merchandising &amp; Display Order (/home)
                        </span>
                        <span className="text-[10px] font-mono-tabular uppercase text-zinc-500">
                          Synced to Cloudflare D1
                        </span>
                      </div>

                      {/* 1. Homepage "New Arrivals" Carousel Toggle + Order Number (Women & Kids — Requires New Arrival ON) */}
                      <div className="p-2.5 bg-zinc-50 border border-zinc-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <label
                          className={`flex items-start sm:items-center gap-2.5 select-none ${
                            prod.isNewArrival
                              ? 'cursor-pointer'
                              : 'cursor-not-allowed opacity-60'
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={!prod.isNewArrival}
                            checked={Boolean(
                              prod.isNewArrival && prod.showInHomeNewArrivals
                            )}
                            onChange={(e) => {
                              if (!prod.isNewArrival) return;
                              const checked = e.target.checked;
                              const deptNewIds = products.filter(
                                (p) =>
                                  p.department === prod.department &&
                                  p.isNewArrival &&
                                  p.showInHomeNewArrivals
                              );
                              const defaultNextOrder =
                                prod.homeNewArrivalsOrder &&
                                prod.homeNewArrivalsOrder > 0
                                  ? prod.homeNewArrivalsOrder
                                  : deptNewIds.length + 1;
                              handleUpdateDraftProductMeta(prod.id, {
                                showInHomeNewArrivals: checked,
                                ...(checked
                                  ? { homeNewArrivalsOrder: defaultNextOrder }
                                  : {}),
                              });
                            }}
                            className="w-4 h-4 mt-0.5 sm:mt-0 accent-zinc-950 cursor-pointer shrink-0 disabled:cursor-not-allowed"
                          />
                          <div>
                            <span className="block text-xs font-bold uppercase tracking-wider text-zinc-950">
                              Show in Homepage &ldquo;New Arrivals&rdquo; Carousel (
                              {prod.department === 'kids' ? 'Kids' : 'Women'})
                            </span>
                            <span className="block text-[11px] text-zinc-500">
                              {prod.isNewArrival
                                ? 'Set order # (1 = first, 2 = second, 3 = third...) in the Homepage New Arrivals section.'
                                : 'Turn ON "Show in New Arrivals" above first to enable Homepage New Arrivals placement.'}
                            </span>
                          </div>
                        </label>

                        <div className="flex items-center gap-1.5 self-start sm:self-center shrink-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                            Order #:
                          </span>
                          <input
                            type="number"
                            min="1"
                            disabled={
                              !prod.isNewArrival || !prod.showInHomeNewArrivals
                            }
                            aria-label="Homepage New Arrivals Order Number"
                            placeholder="1, 2, 3..."
                            value={
                              prod.homeNewArrivalsOrder &&
                              prod.homeNewArrivalsOrder > 0
                                ? String(prod.homeNewArrivalsOrder)
                                : ''
                            }
                            onChange={(e) => {
                              const rawVal = e.target.value.replace(
                                /^0+(?=\d)/,
                                ''
                              );
                              if (rawVal.trim() === '') {
                                handleUpdateDraftProductMeta(prod.id, {
                                  homeNewArrivalsOrder: undefined,
                                });
                                return;
                              }
                              const parsed = Number(rawVal);
                              if (!Number.isNaN(parsed) && parsed >= 1) {
                                handleUpdateDraftProductMeta(prod.id, {
                                  homeNewArrivalsOrder: Math.round(parsed),
                                });
                              }
                            }}
                            className="w-16 px-2 py-1 text-xs font-mono-tabular font-bold text-center bg-white border border-zinc-300 disabled:bg-zinc-100 disabled:text-zinc-400"
                          />
                        </div>
                      </div>

                      {/* 2. Homepage Section 2 Women Category Cover Photo Toggle (Exclusive 1-Per-Category for Jackets, Trousers, Skirts, Denim) */}
                      {(() => {
                        const homeCatTile =
                          prod.department === 'women'
                            ? normalizeHomeWomenCategoryTile(prod.category)
                            : null;
                        if (!homeCatTile) return null;
                        const currentCoverProd = products.find(
                          (p) =>
                            p.id !== prod.id &&
                            p.department === 'women' &&
                            normalizeHomeWomenCategoryTile(p.category) ===
                              homeCatTile &&
                            p.isHomeCategoryCover
                        );
                        return (
                          <div className="p-2.5 bg-zinc-50 border border-zinc-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <label className="flex items-start sm:items-center gap-2.5 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={Boolean(prod.isHomeCategoryCover)}
                                onChange={(e) =>
                                  handleUpdateDraftProductMeta(prod.id, {
                                    isHomeCategoryCover: e.target.checked,
                                  })
                                }
                                className="w-4 h-4 mt-0.5 sm:mt-0 accent-zinc-950 cursor-pointer shrink-0"
                              />
                              <div>
                                <span className="block text-xs font-bold uppercase tracking-wider text-zinc-950">
                                  Use as Homepage &ldquo;Women&rsquo;s{' '}
                                  {homeCatTile}&rdquo; Category Cover Photo
                                </span>
                                <span className="block text-[11px] text-zinc-500">
                                  1 product per category. Turning this ON
                                  displays this item&rsquo;s photo on the
                                  Homepage Women&rsquo;s {homeCatTile} card
                                  {currentCoverProd
                                    ? ` and automatically replaces "${currentCoverProd.name}".`
                                    : '.'}
                                </span>
                              </div>
                            </label>
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider self-start sm:self-center shrink-0 ${
                                prod.isHomeCategoryCover
                                  ? 'bg-zinc-950 text-white'
                                  : 'bg-zinc-100 text-zinc-500 border border-zinc-300'
                              }`}
                            >
                              {prod.isHomeCategoryCover
                                ? `Active ${homeCatTile} Cover`
                                : 'Not Cover'}
                            </span>
                          </div>
                        );
                      })()}

                      {/* 3. Homepage "Bags Collection" Carousel Toggle + Order Number (Only Appears on Bags Products) */}
                      {isBagCategory(prod.category) && (
                        <div className="p-2.5 bg-zinc-50 border border-zinc-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <label className="flex items-start sm:items-center gap-2.5 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={Boolean(prod.showInHomeBags)}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                const activeHomeBags = products.filter(
                                  (p) =>
                                    isBagCategory(p.category) &&
                                    p.showInHomeBags
                                );
                                const defaultNextBagOrder =
                                  prod.homeBagsOrder && prod.homeBagsOrder > 0
                                    ? prod.homeBagsOrder
                                    : activeHomeBags.length + 1;
                                handleUpdateDraftProductMeta(prod.id, {
                                  showInHomeBags: checked,
                                  ...(checked
                                    ? { homeBagsOrder: defaultNextBagOrder }
                                    : {}),
                                });
                              }}
                              className="w-4 h-4 mt-0.5 sm:mt-0 accent-zinc-950 cursor-pointer shrink-0"
                            />
                            <div>
                              <span className="block text-xs font-bold uppercase tracking-wider text-zinc-950">
                                Show in Homepage &ldquo;Bags Collection&rdquo;
                                Carousel
                              </span>
                              <span className="block text-[11px] text-zinc-500">
                                Set order # (1 = first, 2 = second, 3 =
                                third...) in the Homepage Bags Collection
                                section.
                              </span>
                            </div>
                          </label>

                          <div className="flex items-center gap-1.5 self-start sm:self-center shrink-0">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                              Order #:
                            </span>
                            <input
                              type="number"
                              min="1"
                              disabled={!prod.showInHomeBags}
                              aria-label="Homepage Bags Collection Order Number"
                              placeholder="1, 2, 3..."
                              value={
                                prod.homeBagsOrder && prod.homeBagsOrder > 0
                                  ? String(prod.homeBagsOrder)
                                  : ''
                              }
                              onChange={(e) => {
                                const rawVal = e.target.value.replace(
                                  /^0+(?=\d)/,
                                  ''
                                );
                                if (rawVal.trim() === '') {
                                  handleUpdateDraftProductMeta(prod.id, {
                                    homeBagsOrder: undefined,
                                  });
                                  return;
                                }
                                const parsed = Number(rawVal);
                                if (!Number.isNaN(parsed) && parsed >= 1) {
                                  handleUpdateDraftProductMeta(prod.id, {
                                    homeBagsOrder: Math.round(parsed),
                                  });
                                }
                              }}
                              className="w-16 px-2 py-1 text-xs font-mono-tabular font-bold text-center bg-white border border-zinc-300 disabled:bg-zinc-100 disabled:text-zinc-400"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Description Editor */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700">
                          Product Notes / Description
                        </label>
                      </div>
                      <textarea
                        rows={2}
                        value={prod.description || ''}
                        onChange={(e) =>
                          handleUpdateDraftProductMeta(prod.id, {
                            description: e.target.value,
                          })
                        }
                        aria-label="Edit Product Description"
                        placeholder="Optional silhouette and construction notes..."
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                      />
                    </div>

                    {/* Materials Editor (With Checkbox to Add / Hide Material on Website) — Hidden for Full Set */}
                    {!isEditingFullSet && (() => {
                      const savedProdMaterials = prod.materials || [];
                      const displayMaterials = [...allMaterials];
                      for (const savedMat of savedProdMaterials) {
                        const cleanSaved = String(savedMat || '').trim();
                        if (!cleanSaved) continue;
                        const existsInList = displayMaterials.some(
                          (m) => m.trim().toLowerCase() === cleanSaved.toLowerCase()
                        );
                        if (!existsInList) {
                          displayMaterials.push(cleanSaved);
                        }
                      }
                      return (
                        <div className="space-y-2.5 pt-2 border-t border-zinc-200">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-950 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={
                                  editMaterialsOpen ||
                                  savedProdMaterials.length > 0
                                }
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setEditMaterialsOpen(checked);
                                  if (checked) {
                                    const initialMats =
                                      savedProdMaterials.length > 0
                                        ? savedProdMaterials
                                        : allMaterials[0]
                                        ? [allMaterials[0]]
                                        : [];
                                    handleUpdateDraftProductMeta(prod.id, {
                                      materials: initialMats,
                                    });
                                  } else {
                                    handleUpdateDraftProductMeta(prod.id, {
                                      materials: [],
                                    });
                                  }
                                }}
                                className="w-4 h-4 accent-zinc-950 cursor-pointer"
                              />
                              <span>Add / Show Material on Website</span>
                            </label>
                            {(editMaterialsOpen ||
                              savedProdMaterials.length > 0) && (
                              <div className="flex items-center gap-2">
                                {displayMaterials.length > 6 && (
                                  <span className="text-[10px] font-medium text-zinc-400">
                                    Scroll to see all
                                  </span>
                                )}
                                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                                  {savedProdMaterials.length} Selected
                                </span>
                              </div>
                            )}
                          </div>

                          {(editMaterialsOpen ||
                            savedProdMaterials.length > 0) && (
                            <>
                              <div className="max-h-[124px] sm:max-h-[140px] overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] p-2 bg-white border border-zinc-200 rounded-lg">
                                {displayMaterials.length === 0 ? (
                                  <p className="text-[11px] text-zinc-400 py-1">
                                    No saved materials yet. Add a custom material
                                    below.
                                  </p>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5">
                                    {displayMaterials.map((mat) => {
                                      const matLower = mat.trim().toLowerCase();
                                      const active = savedProdMaterials.some(
                                        (m) => m.trim().toLowerCase() === matLower
                                      );
                                      return (
                                        <div
                                          key={mat}
                                          className={`inline-flex items-stretch border transition-colors ${
                                            active
                                              ? 'bg-zinc-950 text-white border-zinc-950'
                                              : 'bg-white text-zinc-700 border-zinc-300'
                                          }`}
                                        >
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditMaterialsOpen(true);
                                              const currentMats =
                                                prod.materials || [];
                                              const nextMats = active
                                                ? currentMats.filter(
                                                    (m) =>
                                                      m.trim().toLowerCase() !==
                                                      matLower
                                                  )
                                                : [...currentMats, mat];
                                              handleUpdateDraftProductMeta(
                                                prod.id,
                                                {
                                                  materials: nextMats,
                                                }
                                              );
                                            }}
                                            className="px-2 py-1 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                                          >
                                            {active && (
                                              <Check className="w-2.5 h-2.5 shrink-0" />
                                            )}
                                            <span>{mat}</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setMaterialPendingDelete(mat);
                                            }}
                                            aria-label={`Delete material ${mat}`}
                                            title={`Delete ${mat}`}
                                            className={`px-1.5 flex items-center justify-center border-l transition-colors cursor-pointer hover:bg-red-600 hover:text-white ${
                                              active
                                                ? 'border-zinc-700 text-zinc-300'
                                                : 'border-zinc-200 text-zinc-400'
                                            }`}
                                          >
                                            <X className="w-3 h-3" />
                                          </button>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5">
                                <input
                                  type="text"
                                  value={editProdNewMaterialInput}
                                  onChange={(e) =>
                                    setEditProdNewMaterialInput(e.target.value)
                                  }
                                  placeholder="Add custom material..."
                                  className="w-full sm:flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                                />
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const clean = editProdNewMaterialInput.trim();
                                    if (!clean) return;
                                    const cleanLower = clean.toLowerCase();
                                    setEditMaterialsOpen(true);
                                    await onAddCustomMaterial(clean);
                                    const currentMats = prod.materials || [];
                                    const nextMats = [
                                      ...currentMats.filter(
                                        (m) =>
                                          m.trim().toLowerCase() !== cleanLower
                                      ),
                                      clean,
                                    ];
                                    await handleUpdateDraftProductMeta(prod.id, {
                                      materials: nextMats,
                                    });
                                    setEditProdNewMaterialInput('');
                                  }}
                                  className="px-3 py-1.5 bg-zinc-900 text-white text-[10px] font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  + Add Material
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Placement Checkboxes & Color Variant Toggle */}
                  {!isEditingFullSet && (
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-zinc-50 border border-zinc-200 rounded-xl">
                      <label className="flex items-center gap-2 font-bold uppercase tracking-wider text-zinc-900 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={hasColors}
                          onChange={(e) =>
                            handleToggleCatalogProductColorMode(
                              prod,
                              e.target.checked
                            )
                          }
                          className="w-4 h-4 accent-zinc-950 cursor-pointer"
                        />
                        <span>Enable Multi-Color Variants</span>
                      </label>

                      <label className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-zinc-800 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(prod.isNewArrival)}
                          onChange={(e) =>
                            handleUpdateDraftProductMeta(prod.id, {
                              isNewArrival: e.target.checked,
                              featured: e.target.checked,
                            })
                          }
                          className="w-4 h-4 accent-zinc-950 cursor-pointer"
                        />
                        <span>Show in New Arrivals</span>
                      </label>
                    </div>
                  )}

                  {/* Full Set Linked Items & Colors Editor (2 or 3 Pieces) */}
                  {isEditingFullSet && (
                    <div className="p-4 bg-zinc-50 border-2 border-zinc-950 rounded-xl space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2.5">
                        <div>
                          <div className="text-xs font-extrabold uppercase tracking-wider text-zinc-950 flex items-center gap-1.5">
                            <Layers className="w-4 h-4" />
                            <span>
                              Full Set Linked Items &amp; Colors (2 or 3 Pieces)
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-600 mt-0.5">
                            Sizes, colors, and stock quantities are synced from
                            the linked store items below. When a customer buys
                            this Full Set, stock is deducted from each linked
                            item.
                          </p>
                        </div>
                        {resolveProductGarmentCode(prod, { allProducts: products }) && (
                          <span className="px-2.5 py-1 bg-zinc-950 text-white text-[10px] font-mono-tabular font-bold uppercase tracking-wider">
                            {formatGarmentCodeRef(
                              resolveProductGarmentCode(prod, { allProducts: products })
                            )}
                          </span>
                        )}
                      </div>

                      {(Array.isArray(prod.setItems) &&
                      prod.setItems.length >= 3
                        ? [0, 1, 2]
                        : [0, 1]
                      ).map((pieceIdx) => {
                        const baseTwoSetItems: FullSetSubItem[] =
                          Array.isArray(prod.setItems) &&
                          prod.setItems.length >= 2
                            ? prod.setItems
                            : [
                                prod.setItems?.[0] || {
                                  productId:
                                    allStandaloneProducts[0]?.id || '',
                                  productName:
                                    allStandaloneProducts[0]?.name ||
                                    'Piece 1',
                                  pieceLabel: 'Top / Shirt',
                                  sizeType:
                                    allStandaloneProducts[0]?.sizeType ||
                                    'letter',
                                  sizes:
                                    allStandaloneProducts[0]?.sizes || ['S', 'M'],
                                  sizeQuantities:
                                    allStandaloneProducts[0]?.sizeQuantities ||
                                    {},
                                },
                                prod.setItems?.[1] || {
                                  productId:
                                    allStandaloneProducts[1]?.id ||
                                    allStandaloneProducts[0]?.id ||
                                    '',
                                  productName:
                                    allStandaloneProducts[1]?.name ||
                                    'Piece 2',
                                  pieceLabel: 'Bottom / Trousers',
                                  sizeType:
                                    allStandaloneProducts[1]?.sizeType ||
                                    'numeric',
                                  sizes:
                                    allStandaloneProducts[1]?.sizes || [
                                      '36',
                                      '38',
                                    ],
                                  sizeQuantities:
                                    allStandaloneProducts[1]?.sizeQuantities ||
                                    {},
                                },
                              ];
                        const currentSetItems: FullSetSubItem[] =
                          baseTwoSetItems;

                        const piece = currentSetItems[pieceIdx];
                        const linkedProd =
                          allStandaloneProducts.find(
                            (p) => p.id === piece?.productId
                          ) ||
                          allStandaloneProducts[pieceIdx] ||
                          allStandaloneProducts[0];

                        const linkedHasColors =
                          Boolean(linkedProd?.hasColors) &&
                          Array.isArray(linkedProd?.colorVariants) &&
                          linkedProd!.colorVariants!.length > 0;

                        const activeColorNames: string[] = linkedHasColors
                          ? Array.isArray(piece?.selectedColors) &&
                            piece.selectedColors.length > 0
                            ? piece.selectedColors
                            : [linkedProd!.colorVariants![0].colorName]
                          : [];

                        const handleUpdateEditFullSetPiece = (
                          nextProd: ProductItem,
                          nextLabel: string,
                          nextColorNames: string[]
                        ) => {
                          const nextHasColors =
                            Boolean(nextProd.hasColors) &&
                            Array.isArray(nextProd.colorVariants) &&
                            nextProd.colorVariants.length > 0;
                          const resolvedColors = nextHasColors
                            ? nextColorNames.length > 0
                              ? nextColorNames
                              : [nextProd.colorVariants![0].colorName]
                            : [];
                          const filteredVars = nextHasColors
                            ? nextProd.colorVariants!.filter((v) =>
                                resolvedColors.some(
                                  (c) =>
                                    c.trim().toLowerCase() ===
                                    v.colorName.trim().toLowerCase()
                                )
                              )
                            : [];
                          const leadVar =
                            filteredVars[0] || nextProd.colorVariants?.[0];
                          const nextSizes =
                            nextHasColors && leadVar
                              ? [...leadVar.sizes]
                              : [...nextProd.sizes];
                          const nextQtyMap =
                            nextHasColors && leadVar
                              ? buildSizeQuantitiesMap(
                                  nextSizes,
                                  leadVar.sizeQuantities
                                )
                              : buildSizeQuantitiesMap(
                                  nextSizes,
                                  nextProd.sizeQuantities
                                );

                          const updatedSub: FullSetSubItem = {
                            productId: nextProd.id,
                            productName: nextProd.name,
                            garmentCode:
                              cleanGarmentCode(leadVar?.garmentCode) ||
                              cleanGarmentCode(nextProd.garmentCode) ||
                              undefined,
                            pieceLabel:
                              nextLabel.trim() ||
                              nextProd.category ||
                              `Piece ${pieceIdx + 1}`,
                            sizeType:
                              (nextHasColors && leadVar?.sizeType) ||
                              nextProd.sizeType,
                            sizes: nextSizes,
                            sizeQuantities: nextQtyMap,
                            selectedColors: filteredVars.map(
                              (v) => v.colorName
                            ),
                            colorVariants: filteredVars.map((v) => ({
                              ...v,
                              sizes: [...v.sizes],
                              sizeQuantities: { ...v.sizeQuantities },
                            })),
                          };

                          const nextSetItems = [...currentSetItems];
                          nextSetItems[pieceIdx] = updatedSub;
                          const combinedGarmentCode =
                            nextSetItems
                              .map((s) =>
                                resolvePieceGarmentCode(s, undefined, products)
                              )
                              .filter(Boolean)
                              .join('+') || prod.garmentCode;
                          handleUpdateDraftProductMeta(prod.id, {
                            isFullSet: true,
                            garmentCode: combinedGarmentCode,
                            materials: [],
                            hasColors: false,
                            colorVariants: [],
                            setItems: nextSetItems,
                          });
                        };

                        const pieceGarmentRef = formatGarmentCodeRef(
                          resolvePieceGarmentCode(piece, undefined, products) ||
                            linkedProd?.garmentCode
                        );

                        return (
                          <div
                            key={pieceIdx}
                            className="p-3.5 bg-white border border-zinc-300 rounded-lg space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-950">
                                Piece {pieceIdx + 1}:{' '}
                                {pieceIdx === 0
                                  ? 'Shirt / Top / Jacket'
                                  : pieceIdx === 1
                                  ? 'Trousers / Skirt / Bottom'
                                  : 'Optional 3rd Piece'}
                              </span>
                              <div className="flex flex-wrap items-center gap-2">
                                {pieceGarmentRef && (
                                  <span className="px-2 py-0.5 bg-zinc-100 border border-zinc-300 text-zinc-800 text-[10px] font-mono-tabular font-bold uppercase">
                                    {pieceGarmentRef}
                                  </span>
                                )}
                                {linkedProd && (
                                  <span className="text-[10px] font-mono-tabular text-zinc-500 uppercase">
                                    Category: {linkedProd.category}
                                  </span>
                                )}
                                {pieceIdx === 2 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleUpdateDraftProductMeta(prod.id, {
                                        isFullSet: true,
                                        setItems: currentSetItems.slice(0, 2),
                                      });
                                    }}
                                    className="px-2 py-0.5 bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold uppercase rounded cursor-pointer flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Remove 3rd Piece</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {(() => {
                              const editPieceCat =
                                linkedProd?.category ||
                                womenCategories[pieceIdx]?.name ||
                                womenCategories[0]?.name ||
                                '';
                              const pieceProdsForCat =
                                womenStandaloneProducts.filter(
                                  (p) =>
                                    p.category.trim().toLowerCase() ===
                                    editPieceCat.trim().toLowerCase()
                                );

                              return (
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                  <div>
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                                      Category (Women Only) *
                                    </label>
                                    <select
                                      aria-label={`Select Piece ${pieceIdx + 1} Category`}
                                      value={editPieceCat}
                                      onChange={(e) => {
                                        const newCat = e.target.value;
                                        const matchingProds =
                                          womenStandaloneProducts.filter(
                                            (p) =>
                                              p.category.trim().toLowerCase() ===
                                              newCat.trim().toLowerCase()
                                          );
                                        if (matchingProds.length > 0) {
                                          const picked = matchingProds[0];
                                          const defaultCols =
                                            picked.hasColors &&
                                            picked.colorVariants?.length
                                              ? [
                                                  picked.colorVariants[0]
                                                    .colorName,
                                                ]
                                              : [];
                                          handleUpdateEditFullSetPiece(
                                            picked,
                                            picked.category ||
                                              `Piece ${pieceIdx + 1}`,
                                            defaultCols
                                          );
                                        }
                                      }}
                                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                                    >
                                      {womenCategories.map((wc) => (
                                        <option key={wc.id} value={wc.name}>
                                          {wc.name}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                                      Product in Category *
                                    </label>
                                    <select
                                      aria-label={`Select Piece ${pieceIdx + 1} Product`}
                                      value={linkedProd?.id || ''}
                                      onChange={(e) => {
                                        const picked = products.find(
                                          (p) => p.id === e.target.value
                                        );
                                        if (!picked) return;
                                        const defaultCols =
                                          picked.hasColors &&
                                          picked.colorVariants?.length
                                            ? [
                                                picked.colorVariants[0]
                                                  .colorName,
                                              ]
                                            : [];
                                        handleUpdateEditFullSetPiece(
                                          picked,
                                          picked.category ||
                                            `Piece ${pieceIdx + 1}`,
                                          defaultCols
                                        );
                                      }}
                                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                                    >
                                      {pieceProdsForCat.length > 0 ? (
                                        pieceProdsForCat.map((sp) => (
                                          <option key={sp.id} value={sp.id}>
                                            {sp.name}
                                            {sp.garmentCode
                                              ? ` (${formatGarmentCodeRef(sp.garmentCode)})`
                                              : ''}{' '}
                                            (${sp.price})
                                          </option>
                                        ))
                                      ) : (
                                        <option value="">
                                          No products in this category
                                        </option>
                                      )}
                                    </select>
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                                      Piece Label Shown on Website
                                    </label>
                                    <input
                                      type="text"
                                      value={piece?.pieceLabel || ''}
                                      onChange={(e) => {
                                        if (!linkedProd) return;
                                        handleUpdateEditFullSetPiece(
                                          linkedProd,
                                          e.target.value,
                                          activeColorNames
                                        );
                                      }}
                                      placeholder={
                                        pieceIdx === 0
                                          ? 'e.g. Shirt / Top'
                                          : 'e.g. Trousers / Pants'
                                      }
                                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                                    />
                                  </div>
                                </div>
                              );
                            })()}

                            {linkedHasColors && linkedProd?.colorVariants && (
                              <div className="p-2.5 bg-zinc-50 border border-zinc-200 rounded space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-800">
                                    Colors to Show in Full Set for{' '}
                                    {linkedProd.name} (Defaults to 1st color if
                                    none selected):
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const allColNames =
                                        linkedProd.colorVariants!.map(
                                          (v) => v.colorName
                                        );
                                      handleUpdateEditFullSetPiece(
                                        linkedProd,
                                        piece?.pieceLabel ||
                                          linkedProd.category,
                                        allColNames
                                      );
                                    }}
                                    className="px-2 py-0.5 bg-zinc-900 text-white text-[10px] font-bold uppercase cursor-pointer"
                                  >
                                    Select All Colors
                                  </button>
                                </div>

                                <div className="flex flex-wrap gap-1.5">
                                  {linkedProd.colorVariants.map((cv) => {
                                    const isColSelected = activeColorNames.some(
                                      (c) =>
                                        c.trim().toLowerCase() ===
                                        cv.colorName.trim().toLowerCase()
                                    );
                                    return (
                                      <button
                                        key={cv.colorName}
                                        type="button"
                                        onClick={() => {
                                          const exists = activeColorNames.some(
                                            (c) =>
                                              c.trim().toLowerCase() ===
                                              cv.colorName.trim().toLowerCase()
                                          );
                                          const nextCols = exists
                                            ? activeColorNames.filter(
                                                (c) =>
                                                  c.trim().toLowerCase() !==
                                                  cv.colorName
                                                    .trim()
                                                    .toLowerCase()
                                              )
                                            : [
                                                ...activeColorNames,
                                                cv.colorName,
                                              ];
                                          handleUpdateEditFullSetPiece(
                                            linkedProd,
                                            piece?.pieceLabel ||
                                              linkedProd.category,
                                            nextCols.length > 0
                                              ? nextCols
                                              : [
                                                  linkedProd.colorVariants![0]
                                                    .colorName,
                                                ]
                                          );
                                        }}
                                        className={`px-2.5 py-1 text-[10px] font-bold uppercase border flex items-center gap-1.5 cursor-pointer ${
                                          isColSelected
                                            ? 'bg-zinc-950 text-white border-zinc-950'
                                            : 'bg-white text-zinc-700 border-zinc-300'
                                        }`}
                                      >
                                        <span
                                          className="w-2.5 h-2.5 rounded-full border border-zinc-400 shrink-0"
                                          style={{
                                            backgroundColor:
                                              cv.colorHex ||
                                              getColorSwatchHex(cv.colorName),
                                          }}
                                        />
                                        <span>{cv.colorName}</span>
                                        {isColSelected && (
                                          <Check className="w-2.5 h-2.5" />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* Add Optional 3rd Piece Button in Edit Product */}
                      {(!Array.isArray(prod.setItems) ||
                        prod.setItems.length < 3) && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              const fallbackPool =
                                womenStandaloneProducts.length > 0
                                  ? womenStandaloneProducts
                                  : allStandaloneProducts;
                              const thirdProd =
                                fallbackPool[2] ||
                                fallbackPool[0];
                              if (!thirdProd) return;
                              const thirdHasColors =
                                Boolean(thirdProd.hasColors) &&
                                Array.isArray(thirdProd.colorVariants) &&
                                thirdProd.colorVariants.length > 0;
                              const leadVar = thirdHasColors
                                ? thirdProd.colorVariants![0]
                                : undefined;
                              const nextSizes = leadVar
                                ? [...leadVar.sizes]
                                : [...thirdProd.sizes];
                              const nextQtyMap = leadVar
                                ? buildSizeQuantitiesMap(
                                    nextSizes,
                                    leadVar.sizeQuantities
                                  )
                                : buildSizeQuantitiesMap(
                                    nextSizes,
                                    thirdProd.sizeQuantities
                                  );
                              const newThirdPiece: FullSetSubItem = {
                                productId: thirdProd.id,
                                productName: thirdProd.name,
                                pieceLabel:
                                  thirdProd.category || 'Third Piece',
                                sizeType:
                                  leadVar?.sizeType || thirdProd.sizeType,
                                sizes: nextSizes,
                                sizeQuantities: nextQtyMap,
                                selectedColors: leadVar
                                  ? [leadVar.colorName]
                                  : [],
                                colorVariants: leadVar
                                  ? [
                                      {
                                        ...leadVar,
                                        sizes: [...leadVar.sizes],
                                        sizeQuantities: {
                                          ...leadVar.sizeQuantities,
                                        },
                                      },
                                    ]
                                  : [],
                              };
                              const existingTwo: FullSetSubItem[] =
                                Array.isArray(prod.setItems) &&
                                prod.setItems.length >= 2
                                  ? prod.setItems.slice(0, 2)
                                  : [
                                      prod.setItems?.[0] || newThirdPiece,
                                      prod.setItems?.[1] || newThirdPiece,
                                    ];
                              handleUpdateDraftProductMeta(prod.id, {
                                isFullSet: true,
                                materials: [],
                                hasColors: false,
                                colorVariants: [],
                                setItems: [...existingTwo, newThirdPiece],
                              });
                            }}
                            className="w-full py-2 px-3 bg-white hover:bg-zinc-100 text-zinc-950 border border-dashed border-zinc-400 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>+ Add Optional 3rd Piece to Full Set</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Per-Size or Per-Color Stock Controls */}
                  {!isEditingFullSet && (hasColors && prod.colorVariants ? (
                    <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-3">
                      <div className="font-bold uppercase tracking-wider text-zinc-900">
                        Select Active Colors for {prod.name}:
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {allColors.map((colName) => {
                          const existingVar = prod.colorVariants!.find(
                            (v) =>
                              v.colorName.toLowerCase() ===
                              colName.toLowerCase()
                          );
                          const active = Boolean(existingVar);
                          const hex =
                            existingVar?.colorHex ||
                            customColorHexMap[colName.toLowerCase()] ||
                            getColorSwatchHex(colName);
                          return (
                            <button
                              key={colName}
                              type="button"
                              onClick={() =>
                                handleToggleCatalogProductColorItem(
                                  prod,
                                  colName
                                )
                              }
                              className={`px-2.5 py-1 text-[10px] font-bold uppercase border flex items-center gap-1.5 cursor-pointer ${
                                active
                                  ? 'bg-zinc-950 text-white border-zinc-950'
                                  : 'bg-white text-zinc-700 border-zinc-300'
                              }`}
                            >
                              <span
                                className="w-2.5 h-2.5 border border-zinc-400 shrink-0"
                                style={{ backgroundColor: hex }}
                              />
                              <span>{colName}</span>
                              {active && <Check className="w-2.5 h-2.5" />}
                            </button>
                          );
                        })}
                      </div>

                      {/* Add Custom Color Name, Hex Code, or Pick from Color Palette */}
                      <div className="p-3 bg-white border border-zinc-300 rounded-lg space-y-2.5">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-800">
                          Add New Color (Name, Hex Code, or Color Palette):
                        </span>
                        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={catalogCustomColorInputs[prod.id] || ''}
                            onChange={(e) =>
                              setCatalogCustomColorInputs((prev) => ({
                                ...prev,
                                [prod.id]: e.target.value,
                              }))
                            }
                            placeholder="Color Name (e.g. Olive, Royal Blue)..."
                            className="w-full sm:flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                          />
                          <div className="flex flex-wrap items-center justify-between sm:justify-start gap-1.5">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="color"
                                value={
                                  /^#([0-9A-Fa-f]{6})$/.test(
                                    catalogCustomColorHexInputs[prod.id] || ''
                                  )
                                    ? catalogCustomColorHexInputs[prod.id]
                                    : '#3D4F2F'
                                }
                                onChange={(e) =>
                                  setCatalogCustomColorHexInputs((prev) => ({
                                    ...prev,
                                    [prod.id]: e.target.value,
                                  }))
                                }
                                aria-label="Pick custom color from color wheel"
                                className="w-8 h-8 p-0.5 bg-white border border-zinc-300 cursor-pointer shrink-0"
                              />
                              <input
                                type="text"
                                value={
                                  catalogCustomColorHexInputs[prod.id] ||
                                  '#3D4F2F'
                                }
                                onChange={(e) =>
                                  setCatalogCustomColorHexInputs((prev) => ({
                                    ...prev,
                                    [prod.id]: e.target.value,
                                  }))
                                }
                                placeholder="#HEX"
                                className="w-24 sm:w-28 px-2 py-1.5 text-xs font-mono-tabular bg-white border border-zinc-300"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleCatalogAddCustomColorToProduct(prod)
                              }
                              className="px-3 py-1.5 bg-zinc-950 text-white text-[10px] font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
                            >
                              + Add Color
                            </button>
                          </div>
                        </div>

                        {/* Quick Color Palette Swatches */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[10px] font-bold uppercase text-zinc-500 mr-1">
                            Palette:
                          </span>
                          {LUXURY_PALETTE_SWATCHES.map((sw) => (
                            <button
                              key={sw.hex}
                              type="button"
                              title={`${sw.name} (${sw.hex})`}
                              onClick={() => {
                                setCatalogCustomColorInputs((prev) => ({
                                  ...prev,
                                  [prod.id]: prev[prod.id]?.trim()
                                    ? prev[prod.id]
                                    : sw.name,
                                }));
                                setCatalogCustomColorHexInputs((prev) => ({
                                  ...prev,
                                  [prod.id]: sw.hex,
                                }));
                              }}
                              className="flex items-center gap-1 px-1.5 py-0.5 text-[10px] bg-zinc-50 hover:bg-zinc-100 border border-zinc-300 cursor-pointer"
                            >
                              <span
                                className="w-3 h-3 border border-zinc-400 shrink-0"
                                style={{ backgroundColor: sw.hex }}
                              />
                              <span className="text-zinc-700">{sw.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-3 pt-2">
                        {prod.colorVariants.map((variant) => {
                          const hex =
                            variant.colorHex ||
                            customColorHexMap[
                              variant.colorName.toLowerCase()
                            ] ||
                            getColorSwatchHex(variant.colorName);
                          const sizeInputKey = `${prod.id}-${variant.colorName}`;
                          const presetList = getPresetsForSizeType(
                            variant.sizeType
                          );
                          const gUrls = variant.galleryUrls || [];
                          return (
                            <div
                              key={variant.colorName}
                              className="p-3.5 bg-white border border-zinc-300 rounded-lg space-y-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-200">
                                <div className="flex items-center gap-2">
                                  <input
                                    type="color"
                                    value={
                                      /^#([0-9A-Fa-f]{6})$/.test(hex)
                                        ? hex
                                        : '#09090B'
                                    }
                                    onChange={(e) => {
                                      const nextHex = e.target.value;
                                      setCustomColorHexMap((prev) => ({
                                        ...prev,
                                        [variant.colorName.toLowerCase()]:
                                          nextHex,
                                      }));
                                      handleCatalogVariantChange(
                                        prod,
                                        variant.colorName,
                                        (v) => ({
                                          ...v,
                                          colorHex: nextHex,
                                        })
                                      );
                                    }}
                                    title="Click to adjust color swatch hex"
                                    className="w-6 h-6 p-0.5 bg-white border border-zinc-400 cursor-pointer shrink-0"
                                  />
                                  <span className="font-extrabold uppercase text-zinc-950 text-xs">
                                    {variant.colorName}
                                  </span>
                                  <span className="text-[10px] font-mono-tabular text-zinc-500">
                                    ({hex})
                                  </span>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-600 whitespace-nowrap">
                                    Garment:
                                  </label>
                                  <input
                                    type="text"
                                    value={
                                      editVariantGarmentInputs[sizeInputKey] !==
                                      undefined
                                        ? editVariantGarmentInputs[sizeInputKey]
                                        : variant.garmentCode || ''
                                    }
                                    onChange={(e) => {
                                      const rawVal = e.target.value;
                                      setEditVariantGarmentInputs((prev) => ({
                                        ...prev,
                                        [sizeInputKey]: rawVal,
                                      }));
                                      handleCatalogVariantChange(
                                        prod,
                                        variant.colorName,
                                        (v) => ({
                                          ...v,
                                          garmentCode: cleanGarmentCode(rawVal),
                                        })
                                      );
                                    }}
                                    onBlur={() => {
                                      const currentVal =
                                        editVariantGarmentInputs[sizeInputKey];
                                      if (currentVal !== undefined) {
                                        const cleaned =
                                          cleanGarmentCode(currentVal);
                                        setEditVariantGarmentInputs((prev) => ({
                                          ...prev,
                                          [sizeInputKey]: cleaned,
                                        }));
                                        handleCatalogVariantChange(
                                          prod,
                                          variant.colorName,
                                          (v) => ({
                                            ...v,
                                            garmentCode: cleaned,
                                          })
                                        );
                                      }
                                    }}
                                    placeholder={
                                      prod.garmentCode
                                        ? `Default: ${prod.garmentCode}`
                                        : 'Optional (e.g. W-2278)'
                                    }
                                    aria-label={`Garment code for color ${variant.colorName}`}
                                    className="w-36 sm:w-44 px-2 py-1 text-[11px] font-mono-tabular uppercase bg-white border border-zinc-300 focus:border-zinc-950 focus:outline-none"
                                  />
                                </div>
                              </div>

                              {/* 4 Upload Photos for this Color */}
                              <div className="space-y-2 p-2.5 bg-zinc-50 border border-zinc-200 rounded-lg">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-800">
                                  4 Photos for {variant.colorName} (Photo #1
                                  shows on website card when color is clicked;
                                  all 4 appear in item pop-up):
                                </div>
                                {/* Photo 1 (Main Color Photo) */}
                                <div>
                                  <span className="block text-[10px] font-bold uppercase text-zinc-700 mb-0.5">
                                    1. Primary Photo (Shown on Website Card &amp; First in Pop-up) *
                                  </span>
                                  <div className="flex flex-col sm:flex-row sm:items-start gap-1.5">
                                    <input
                                      type="text"
                                      value={variant.imageUrl}
                                      onChange={(e) =>
                                        handleCatalogVariantChange(
                                          prod,
                                          variant.colorName,
                                          (v) => ({
                                            ...v,
                                            imageUrl: e.target.value,
                                          })
                                        )
                                      }
                                      placeholder={`Photo #1 URL for ${variant.colorName}`}
                                      className="w-full sm:flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                                    />
                                    <div className="flex flex-wrap items-center justify-end gap-1.5 w-full sm:w-auto shrink-0">
                                      <R2ImageUploadButton
                                        compact={true}
                                        label={
                                          variant.imageUrl?.trim()
                                            ? 'Replace Photo'
                                            : 'Upload Photo'
                                        }
                                        ariaLabel={`Upload Photo 1 for ${prod.name} color ${variant.colorName}`}
                                        onUploaded={(url) => {
                                          setDraftUploadedR2Urls((prev) =>
                                            prev.includes(url)
                                              ? prev
                                              : [...prev, url]
                                          );
                                          handleCatalogVariantChange(
                                            prod,
                                            variant.colorName,
                                            (v) => ({
                                              ...v,
                                              imageUrl: url,
                                            })
                                          );
                                        }}
                                      />
                                      {Boolean(variant.imageUrl?.trim()) && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setImagePendingDelete({
                                              label: `${prod.name} (${variant.colorName} · Photo #1)`,
                                              imageUrl: variant.imageUrl,
                                              skipImmediateR2Delete: true,
                                              onConfirm: () =>
                                                handleCatalogVariantChange(
                                                  prod,
                                                  variant.colorName,
                                                  (v) => ({
                                                    ...v,
                                                    imageUrl: '',
                                                  })
                                                ),
                                            })
                                          }
                                          aria-label={`Delete Photo 1 for ${prod.name} color ${variant.colorName}`}
                                          title="Delete this image"
                                          className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                          <span>Delete</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* Photos 2, 3, 4 (Pop-up Gallery Photos for this Color) */}
                                {[0, 1, 2].map((gIdx) => (
                                  <div key={gIdx}>
                                    <span className="block text-[10px] font-bold uppercase text-zinc-600 mb-0.5">
                                      {gIdx + 2}. Color Photo #{gIdx + 2} (Shown in Product Pop-up)
                                    </span>
                                    <div className="flex flex-col sm:flex-row sm:items-start gap-1.5">
                                      <input
                                        type="text"
                                        value={gUrls[gIdx] || ''}
                                        onChange={(e) => {
                                          const nextVal = e.target.value;
                                          handleCatalogVariantChange(
                                            prod,
                                            variant.colorName,
                                            (v) => {
                                              const nextGallery = [
                                                ...(v.galleryUrls || [
                                                  '',
                                                  '',
                                                  '',
                                                ]),
                                              ];
                                              while (nextGallery.length < 3) {
                                                nextGallery.push('');
                                              }
                                              nextGallery[gIdx] = nextVal;
                                              return {
                                                ...v,
                                                galleryUrls: nextGallery,
                                              };
                                            }
                                          );
                                        }}
                                        placeholder={`Photo #${gIdx + 2} URL for ${variant.colorName} (Optional)`}
                                        className="w-full sm:flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                                      />
                                      <div className="flex flex-wrap items-center justify-end gap-1.5 w-full sm:w-auto shrink-0">
                                        <R2ImageUploadButton
                                          compact={true}
                                          label={
                                            gUrls[gIdx]?.trim()
                                              ? 'Replace Photo'
                                              : 'Upload Photo'
                                          }
                                          ariaLabel={`Upload Photo ${gIdx + 2} for ${prod.name} color ${variant.colorName}`}
                                          onUploaded={(url) => {
                                            setDraftUploadedR2Urls((prev) =>
                                              prev.includes(url)
                                                ? prev
                                                : [...prev, url]
                                            );
                                            handleCatalogVariantChange(
                                              prod,
                                              variant.colorName,
                                              (v) => {
                                                const nextGallery = [
                                                  ...(v.galleryUrls || [
                                                    '',
                                                    '',
                                                    '',
                                                  ]),
                                                ];
                                                while (nextGallery.length < 3) {
                                                  nextGallery.push('');
                                                }
                                                nextGallery[gIdx] = url;
                                                return {
                                                  ...v,
                                                  galleryUrls: nextGallery,
                                                };
                                              }
                                            );
                                          }}
                                        />
                                        {Boolean(gUrls[gIdx]?.trim()) && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setImagePendingDelete({
                                                label: `${prod.name} (${variant.colorName} · Photo #${gIdx + 2})`,
                                                imageUrl: gUrls[gIdx],
                                                skipImmediateR2Delete: true,
                                                onConfirm: () =>
                                                  handleCatalogVariantChange(
                                                    prod,
                                                    variant.colorName,
                                                    (v) => {
                                                      const nextGallery = [
                                                        ...(v.galleryUrls || [
                                                          '',
                                                          '',
                                                          '',
                                                        ]),
                                                      ];
                                                      while (
                                                        nextGallery.length < 3
                                                      ) {
                                                        nextGallery.push('');
                                                      }
                                                      nextGallery[gIdx] = '';
                                                      return {
                                                        ...v,
                                                        galleryUrls: nextGallery,
                                                      };
                                                    }
                                                  ),
                                              })
                                            }
                                            aria-label={`Delete Photo ${gIdx + 2} for ${prod.name} color ${variant.colorName}`}
                                            title="Delete this image"
                                            className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                            <span>Delete</span>
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>

                              {/* 4 Size Type Buttons for this Color */}
                              <div className="space-y-2">
                                <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-800">
                                  Size Type for {variant.colorName} (Choose
                                  Letter, Number, Months, or Years):
                                </span>
                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                                  {(
                                    [
                                      {
                                        id: 'letter',
                                        label: '1. Letter (XS–XL)',
                                      },
                                      {
                                        id: 'dual_letter',
                                        label: '2. S/M, M/L, L/XL',
                                      },
                                      {
                                        id: 'numeric',
                                        label: '3. Number (36, 38...)',
                                      },
                                      {
                                        id: 'months',
                                        label: '4. Months (Baby)',
                                      },
                                      {
                                        id: 'years',
                                        label: '5. Years (Kids)',
                                      },
                                    ] as { id: SizeType; label: string }[]
                                  ).map((st) => (
                                    <button
                                      key={st.id}
                                      type="button"
                                      onClick={() => {
                                        const nextSizes =
                                          getPresetsForSizeType(st.id);
                                        handleCatalogVariantChange(
                                          prod,
                                          variant.colorName,
                                          (v) => ({
                                            ...v,
                                            sizeType: st.id,
                                            sizes: nextSizes,
                                            sizeQuantities:
                                              buildSizeQuantitiesMap(
                                                nextSizes,
                                                {}
                                              ),
                                          })
                                        );
                                      }}
                                      className={`py-1.5 px-2 text-[10px] font-bold uppercase border cursor-pointer ${
                                        variant.sizeType === st.id
                                          ? 'bg-zinc-950 text-white border-zinc-950'
                                          : 'bg-white text-zinc-700 border-zinc-300'
                                      }`}
                                    >
                                      {st.label}
                                    </button>
                                  ))}
                                </div>

                                {/* Preset Sizes Toggle */}
                                <div className="flex flex-wrap gap-1.5 pt-1">
                                  {presetList.map((presetSz) => {
                                    const active =
                                      variant.sizes.includes(presetSz);
                                    return (
                                      <button
                                        key={presetSz}
                                        type="button"
                                        onClick={() =>
                                          handleCatalogVariantChange(
                                            prod,
                                            variant.colorName,
                                            (v) => {
                                              const nextSizes = active
                                                ? v.sizes.filter(
                                                    (s) => s !== presetSz
                                                  )
                                                : [...v.sizes, presetSz];
                                              return {
                                                ...v,
                                                sizes: nextSizes,
                                                sizeQuantities:
                                                  buildSizeQuantitiesMap(
                                                    nextSizes,
                                                    v.sizeQuantities
                                                  ),
                                              };
                                            }
                                          )
                                        }
                                        className={`px-2 py-1 text-[10px] font-mono-tabular font-semibold border flex items-center gap-1 cursor-pointer ${
                                          active
                                            ? 'bg-zinc-950 text-white border-zinc-950'
                                            : 'bg-white text-zinc-700 border-zinc-300'
                                        }`}
                                      >
                                        {active && (
                                          <Check className="w-2.5 h-2.5" />
                                        )}
                                        <span>{presetSz}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Per-Size Stock (Writable Input + Minus/Plus) & Custom Size Input */}
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                {variant.sizes.map((sz) => {
                                  const q = variant.sizeQuantities?.[sz] ?? 5;
                                  const isZero = q <= 0;
                                  return (
                                    <div
                                      key={sz}
                                      className={`flex items-center border px-1.5 py-0.5 text-[10px] font-mono-tabular ${
                                        isZero
                                          ? 'border-red-300 bg-red-50/50 text-zinc-400'
                                          : 'border-zinc-300 bg-zinc-50 text-zinc-950'
                                      }`}
                                    >
                                      <span className="px-1 font-bold">
                                        {sz}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCatalogVariantChange(
                                            prod,
                                            variant.colorName,
                                            (v) => ({
                                              ...v,
                                              sizeQuantities: {
                                                ...v.sizeQuantities,
                                                [sz]: Math.max(0, q - 1),
                                              },
                                            })
                                          )
                                        }
                                        aria-label={`Decrease quantity for ${prod.name} (${variant.colorName}) size ${sz}`}
                                        className="p-0.5 hover:bg-zinc-200 cursor-pointer"
                                      >
                                        <Minus className="w-2.5 h-2.5" />
                                      </button>
                                      <input
                                        type="number"
                                        min="0"
                                        value={q}
                                        aria-label={`Quantity for ${prod.name} (${variant.colorName}) size ${sz}`}
                                        onChange={(e) => {
                                          const rawVal = e.target.value;
                                          const parsed =
                                            rawVal === ''
                                              ? 0
                                              : Math.max(
                                                  0,
                                                  Math.floor(
                                                    Number(rawVal) || 0
                                                  )
                                                );
                                          handleCatalogVariantChange(
                                            prod,
                                            variant.colorName,
                                            (v) => ({
                                              ...v,
                                              sizeQuantities: {
                                                ...v.sizeQuantities,
                                                [sz]: parsed,
                                              },
                                            })
                                          );
                                        }}
                                        className="w-12 px-1 py-0.5 text-center font-mono-tabular font-bold bg-white border border-zinc-300 text-zinc-950 focus:border-zinc-950 focus:outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCatalogVariantChange(
                                            prod,
                                            variant.colorName,
                                            (v) => ({
                                              ...v,
                                              sizeQuantities: {
                                                ...v.sizeQuantities,
                                                [sz]: q + 1,
                                              },
                                            })
                                          )
                                        }
                                        aria-label={`Increase quantity for ${prod.name} (${variant.colorName}) size ${sz}`}
                                        className="p-0.5 hover:bg-zinc-200 cursor-pointer"
                                      >
                                        <Plus className="w-2.5 h-2.5" />
                                      </button>
                                    </div>
                                  );
                                })}

                                <div className="flex items-center gap-1.5 w-full sm:w-auto pt-1 sm:pt-0">
                                  <input
                                    type="text"
                                    value={
                                      catalogCustomSizeInputs[sizeInputKey] ||
                                      ''
                                    }
                                    onChange={(e) =>
                                      setCatalogCustomSizeInputs((prev) => ({
                                        ...prev,
                                        [sizeInputKey]: e.target.value,
                                      }))
                                    }
                                    placeholder={
                                      variant.sizeType === 'months'
                                        ? 'Custom Months (e.g. 0-3 Months)'
                                        : variant.sizeType === 'years'
                                        ? 'Custom Years (e.g. 10-11 Years)'
                                        : variant.sizeType === 'dual_letter'
                                        ? 'Custom size (e.g. XS/S, XL/XXL)'
                                        : 'Custom size (e.g. 36, XXL)'
                                    }
                                    className="flex-1 sm:w-44 min-w-0 px-2 py-1 text-[10px] border border-zinc-300"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const rawSz = (
                                        catalogCustomSizeInputs[sizeInputKey] ||
                                        ''
                                      ).trim();
                                      if (!rawSz) return;
                                      const normalized = normalizeSizeEntry(
                                        rawSz,
                                        variant.sizeType
                                      );
                                      if (!normalized) return;
                                      registerCustomSizePreset(
                                        variant.sizeType,
                                        normalized
                                      );
                                      handleCatalogVariantChange(
                                        prod,
                                        variant.colorName,
                                        (v) => ({
                                          ...v,
                                          sizes: v.sizes.includes(normalized)
                                            ? v.sizes
                                            : [...v.sizes, normalized],
                                          sizeQuantities: {
                                            ...v.sizeQuantities,
                                            [normalized]:
                                              v.sizeQuantities?.[normalized] ??
                                              5,
                                          },
                                        })
                                      );
                                      setCatalogCustomSizeInputs((prev) => ({
                                        ...prev,
                                        [sizeInputKey]: '',
                                      }));
                                    }}
                                    className="px-2.5 py-1 bg-zinc-900 text-white text-[10px] font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    + Add Size
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-3">
                      <span className="block font-bold uppercase tracking-wider text-zinc-800">
                        Size Type, Sizes &amp; Per-Size Stock Controls (
                        {prod.sizeType}):
                      </span>

                      {/* 5 Size Type Buttons for Single-Color Product */}
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                        {(
                          [
                            { id: 'letter', label: '1. Letter (XS–XL)' },
                            { id: 'dual_letter', label: '2. S/M, M/L, L/XL' },
                            { id: 'numeric', label: '3. Number (36, 38...)' },
                            { id: 'months', label: '4. Months (Baby)' },
                            { id: 'years', label: '5. Years (Kids)' },
                          ] as { id: SizeType; label: string }[]
                        ).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              const nextSizes = getPresetsForSizeType(st.id);
                              handleUpdateDraftProductMeta(prod.id, {
                                sizeType: st.id,
                                sizes: nextSizes,
                                sizeQuantities: buildSizeQuantitiesMap(
                                  nextSizes,
                                  {}
                                ),
                              });
                            }}
                            className={`py-1.5 px-2 text-[10px] font-bold uppercase border cursor-pointer ${
                              prod.sizeType === st.id
                                ? 'bg-zinc-950 text-white border-zinc-950'
                                : 'bg-white text-zinc-700 border-zinc-300'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>

                      {/* Preset Sizes Toggle for Single-Color Product */}
                      <div className="flex flex-wrap gap-1.5">
                        {getPresetsForSizeType(prod.sizeType).map(
                          (presetSz) => {
                            const active = prod.sizes.includes(presetSz);
                            return (
                              <button
                                key={presetSz}
                                type="button"
                                onClick={() => {
                                  const nextSizes = active
                                    ? prod.sizes.filter((s) => s !== presetSz)
                                    : [...prod.sizes, presetSz];
                                  if (nextSizes.length === 0) return;
                                  handleUpdateDraftProductMeta(prod.id, {
                                    sizes: nextSizes,
                                    sizeQuantities: buildSizeQuantitiesMap(
                                      nextSizes,
                                      prod.sizeQuantities
                                    ),
                                  });
                                }}
                                className={`px-2 py-1 text-[10px] font-mono-tabular font-semibold border flex items-center gap-1 cursor-pointer ${
                                  active
                                    ? 'bg-zinc-950 text-white border-zinc-950'
                                    : 'bg-white text-zinc-700 border-zinc-300'
                                }`}
                              >
                                {active && <Check className="w-2.5 h-2.5" />}
                                <span>{presetSz}</span>
                              </button>
                            );
                          }
                        )}
                      </div>

                      {/* Per-Size Quantity Adjusters (Writable Input + Minus/Plus) + Custom Size Input */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {prod.sizes.map((sz) => {
                          const szQty = getSizeQuantity(prod, sz);
                          const isZero = szQty <= 0;
                          return (
                            <div
                              key={sz}
                              className={`flex items-center border px-2 py-1 text-xs font-mono-tabular ${
                                isZero
                                  ? 'border-red-300 bg-red-50/50 text-zinc-400'
                                  : 'border-zinc-300 bg-white text-zinc-950'
                              }`}
                            >
                              <span className="px-1 font-bold">{sz}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateDraftProductSizeQuantity(
                                    prod.id,
                                    sz,
                                    Math.max(0, szQty - 1)
                                  )
                                }
                                aria-label={`Decrease quantity for ${prod.name} size ${sz}`}
                                className="p-1 text-zinc-700 hover:bg-zinc-200 cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <input
                                type="number"
                                min="0"
                                value={szQty}
                                aria-label={`Quantity for ${prod.name} size ${sz}`}
                                onChange={(e) => {
                                  const rawVal = e.target.value;
                                  const parsed =
                                    rawVal === ''
                                      ? 0
                                      : Math.max(
                                          0,
                                          Math.floor(Number(rawVal) || 0)
                                        );
                                  handleUpdateDraftProductSizeQuantity(
                                    prod.id,
                                    sz,
                                    parsed
                                  );
                                }}
                                className="w-14 px-1 py-0.5 text-center font-mono-tabular font-bold bg-zinc-50 border border-zinc-300 text-zinc-950 focus:border-zinc-950 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateDraftProductSizeQuantity(
                                    prod.id,
                                    sz,
                                    szQty + 1
                                  )
                                }
                                aria-label={`Increase quantity for ${prod.name} size ${sz}`}
                                className="p-1 text-zinc-700 hover:bg-zinc-200 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          );
                        })}

                        <div className="flex items-center gap-1.5 w-full sm:w-auto pt-1 sm:pt-0">
                          <input
                            type="text"
                            value={editProdCustomSizeInput}
                            onChange={(e) =>
                              setEditProdCustomSizeInput(e.target.value)
                            }
                            placeholder={
                              prod.sizeType === 'months'
                                ? 'Custom Months (e.g. 0-3 Months)'
                                : prod.sizeType === 'years'
                                ? 'Custom Years (e.g. 10-11 Years)'
                                : prod.sizeType === 'dual_letter'
                                ? 'Custom size (e.g. XS/S, XL/XXL)'
                                : 'Custom size (e.g. 36, XXL)'
                            }
                            className="flex-1 sm:w-44 min-w-0 px-2 py-1 text-[10px] bg-white border border-zinc-300"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const rawSz = editProdCustomSizeInput.trim();
                              if (!rawSz) return;
                              const normalized = normalizeSizeEntry(
                                rawSz,
                                prod.sizeType
                              );
                              if (!normalized) return;
                              registerCustomSizePreset(
                                prod.sizeType,
                                normalized
                              );
                              const nextSizes = prod.sizes.includes(normalized)
                                ? prod.sizes
                                : [...prod.sizes, normalized];
                              handleUpdateDraftProductMeta(prod.id, {
                                sizes: nextSizes,
                                sizeQuantities: {
                                  ...prod.sizeQuantities,
                                  [normalized]:
                                    prod.sizeQuantities?.[normalized] ?? 5,
                                },
                              });
                              setEditProdCustomSizeInput('');
                            }}
                            className="px-2.5 py-1 bg-zinc-900 text-white text-[10px] font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
                          >
                            + Add Size
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Discount Editor */}
                  <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl flex flex-wrap items-center gap-3">
                    <span className="font-bold uppercase tracking-wider text-zinc-800">
                      Item Discount:
                    </span>
                    <select
                      value={prod.discountType || 'none'}
                      onChange={(e) => {
                        const nextType = e.target.value as DiscountType;
                        const nextVal =
                          nextType === 'none'
                            ? 0
                            : prod.discountValue && prod.discountValue > 0
                            ? prod.discountValue
                            : 10;
                        setEditProdDiscountInputs((prev) => ({
                          ...prev,
                          [prod.id]:
                            nextType === 'none' ? '' : String(nextVal),
                        }));
                        handleUpdateDraftProductMeta(prod.id, {
                          discountType: nextType,
                          discountValue: nextVal,
                        });
                      }}
                      className="px-2.5 py-1.5 border border-zinc-300 bg-white text-xs"
                    >
                      <option value="none">No Discount</option>
                      <option value="percentage">Percentage (% Off)</option>
                      <option value="fixed">Dollar Amount ($ Off)</option>
                    </select>
                    {prod.discountType && prod.discountType !== 'none' && (
                      <input
                        type="number"
                        min="0"
                        placeholder="e.g. 10"
                        value={
                          editProdDiscountInputs[prod.id] !== undefined
                            ? editProdDiscountInputs[prod.id]
                            : prod.discountValue && prod.discountValue > 0
                            ? String(prod.discountValue)
                            : ''
                        }
                        onChange={(e) => {
                          const rawVal = e.target.value.replace(
                            /^0+(?=\d)/,
                            ''
                          );
                          setEditProdDiscountInputs((prev) => ({
                            ...prev,
                            [prod.id]: rawVal,
                          }));
                          if (rawVal.trim() === '') {
                            handleUpdateDraftProductMeta(prod.id, {
                              discountValue: 0,
                            });
                            return;
                          }
                          const parsed = Number(rawVal);
                          if (!Number.isNaN(parsed) && parsed >= 0) {
                            handleUpdateDraftProductMeta(prod.id, {
                              discountValue: parsed,
                            });
                          }
                        }}
                        className="w-24 px-2.5 py-1.5 border border-zinc-300 bg-white font-mono-tabular text-xs"
                      />
                    )}
                  </div>

                  {/* Up to 4 Product Image URLs Editor (with Replace & Delete Image) */}
                  <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-2.5">
                    <div className="font-bold uppercase tracking-wider text-zinc-800">
                      Product Image URLs (Up to 4 Angles — Upload, Replace, or
                      Delete Any Image):
                    </div>
                    <div className="space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-start gap-1.5">
                        <input
                          type="text"
                          value={prod.imageUrl || ''}
                          onChange={(e) =>
                            handleUpdateDraftProductMeta(prod.id, {
                              imageUrl: e.target.value,
                            })
                          }
                          placeholder="1. Primary Image URL"
                          className="w-full sm:flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                        />
                        <div className="flex flex-wrap items-center justify-end gap-1.5 w-full sm:w-auto shrink-0">
                          <R2ImageUploadButton
                            compact={true}
                            label={
                              prod.imageUrl?.trim()
                                ? 'Replace Photo'
                                : 'Upload Photo'
                            }
                            ariaLabel={`Upload Primary Photo for ${prod.name}`}
                            onUploaded={(url) => {
                              setDraftUploadedR2Urls((prev) =>
                                prev.includes(url) ? prev : [...prev, url]
                              );
                              handleUpdateDraftProductMeta(prod.id, {
                                imageUrl: url,
                              });
                            }}
                          />
                          {Boolean(prod.imageUrl?.trim()) && (
                            <button
                              type="button"
                              onClick={() =>
                                setImagePendingDelete({
                                  label: `${prod.name} (Primary Image #1)`,
                                  imageUrl: prod.imageUrl,
                                  skipImmediateR2Delete: true,
                                  onConfirm: () =>
                                    handleUpdateDraftProductMeta(prod.id, {
                                      imageUrl: '',
                                    }),
                                })
                              }
                              aria-label={`Delete Primary Photo for ${prod.name}`}
                              title="Delete this image"
                              className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                      {[0, 1, 2].map((gIdx) => {
                        const currentGalleryUrl =
                          prod.galleryUrls?.[gIdx] || '';
                        return (
                          <div
                            key={gIdx}
                            className="flex flex-col sm:flex-row sm:items-start gap-1.5"
                          >
                            <input
                              type="text"
                              value={currentGalleryUrl}
                              onChange={(e) => {
                                const current = [
                                  prod.galleryUrls?.[0] || '',
                                  prod.galleryUrls?.[1] || '',
                                  prod.galleryUrls?.[2] || '',
                                ];
                                current[gIdx] = e.target.value;
                                handleUpdateDraftProductMeta(prod.id, {
                                  galleryUrls: current,
                                });
                              }}
                              placeholder={`${gIdx + 2}. Image URL #${
                                gIdx + 2
                              } (Optional)`}
                              className="w-full sm:flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                            />
                            <div className="flex flex-wrap items-center justify-end gap-1.5 w-full sm:w-auto shrink-0">
                              <R2ImageUploadButton
                                compact={true}
                                label={
                                  currentGalleryUrl.trim()
                                    ? 'Replace Photo'
                                    : 'Upload Photo'
                                }
                                ariaLabel={`Upload Photo #${gIdx + 2} for ${
                                  prod.name
                                }`}
                                onUploaded={(url) => {
                                  setDraftUploadedR2Urls((prev) =>
                                    prev.includes(url) ? prev : [...prev, url]
                                  );
                                  const current = [
                                    prod.galleryUrls?.[0] || '',
                                    prod.galleryUrls?.[1] || '',
                                    prod.galleryUrls?.[2] || '',
                                  ];
                                  current[gIdx] = url;
                                  handleUpdateDraftProductMeta(prod.id, {
                                    galleryUrls: current,
                                  });
                                }}
                              />
                              {Boolean(currentGalleryUrl.trim()) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setImagePendingDelete({
                                      label: `${prod.name} (Image #${gIdx + 2})`,
                                      imageUrl: currentGalleryUrl,
                                      skipImmediateR2Delete: true,
                                      onConfirm: () => {
                                        const current = [
                                          prod.galleryUrls?.[0] || '',
                                          prod.galleryUrls?.[1] || '',
                                          prod.galleryUrls?.[2] || '',
                                        ];
                                        current[gIdx] = '';
                                        handleUpdateDraftProductMeta(prod.id, {
                                          galleryUrls: current,
                                        });
                                      },
                                    })
                                  }
                                  aria-label={`Delete Photo #${gIdx + 2} for ${
                                    prod.name
                                  }`}
                                  title="Delete this image"
                                  className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-200">
                    <button
                      type="button"
                      onClick={() => {
                        setProductPendingDelete(prod);
                      }}
                      className="px-3.5 py-2 rounded-xl border border-red-300 text-red-700 hover:bg-red-50 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Item</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSaveProductModalError('');
                        setProductPendingSave(prod);
                      }}
                      className="px-5 sm:px-6 py-2.5 rounded-xl bg-zinc-950 text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-800 cursor-pointer flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Save Product</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* =========================================================================
          POP-UP MODAL 4: ADD NEW PRODUCT MODAL (Opened via "+ Add Product")
         ========================================================================= */}
      {isAddProductModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-product-modal-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-6 overflow-y-auto"
        >
          <div className="bg-white text-zinc-950 border border-zinc-300 rounded-2xl max-w-3xl w-full p-3.5 sm:p-7 space-y-5 shadow-2xl my-auto max-h-[90dvh] [-webkit-overflow-scrolling:touch] overflow-y-auto overflow-x-hidden">
            <div className="flex items-start justify-between gap-2 border-b border-zinc-200 pb-3 sticky top-0 bg-white z-10">
              <div className="min-w-0">
                <h2
                  id="add-product-modal-title"
                  className="font-display text-base sm:text-lg font-extrabold uppercase tracking-[0.08em] text-zinc-950"
                >
                  Add New Product Item
                </h2>
                <p className="text-xs text-zinc-500">
                  Configure product details, discounts, 4:5 photos, colors, and
                  per-size stock.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddProductModalOpen(false)}
                aria-label="Close Add Product Modal"
                className="p-2 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProductSubmit} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-900 mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="E.g. HOURGLASS SUEDE BIKER JACKET"
                    className="w-full px-3 py-2 text-xs border border-zinc-300 focus:border-zinc-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-900 mb-1">
                    Garment (Ref Code)
                  </label>
                  <input
                    type="text"
                    value={itemGarmentCode}
                    onChange={(e) => setItemGarmentCode(e.target.value)}
                    placeholder="e.g. W-2278 or F-6752"
                    aria-label="New Product Garment Code"
                    className="w-full px-3 py-2 text-xs font-mono-tabular border border-zinc-300 focus:border-zinc-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-900 mb-1">
                    Price (USD) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={itemPrice}
                    onChange={(e) =>
                      setItemPrice(e.target.value.replace(/^0+(?=\d)/, ''))
                    }
                    className="w-full px-3 py-2 text-xs font-mono-tabular border border-zinc-300 focus:border-zinc-950 focus:outline-none"
                  />
                </div>
              </div>

              <div className="p-3.5 bg-zinc-50 border border-zinc-200 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-900 mb-1">
                      Item Discount Type ($ or %)
                    </label>
                    <select
                      value={itemDiscountType}
                      onChange={(e) => {
                        const nextType = e.target.value as DiscountType;
                        setItemDiscountType(nextType);
                        if (nextType === 'none') {
                          setItemDiscountValue('');
                        } else if (itemDiscountValue === '0') {
                          setItemDiscountValue('');
                        }
                      }}
                      aria-label="Item discount type"
                      className="w-full px-3 py-2 text-xs border border-zinc-300 bg-white"
                    >
                      <option value="none">No Discount</option>
                      <option value="percentage">
                        Percentage Discount (%)
                      </option>
                      <option value="fixed">Dollar Amount Discount ($)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-900 mb-1">
                      Discount Amount (
                      {itemDiscountType === 'percentage' ? '%' : '$'})
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder={
                        itemDiscountType === 'none' ? '0' : 'e.g. 10'
                      }
                      disabled={itemDiscountType === 'none'}
                      value={itemDiscountValue}
                      onChange={(e) =>
                        setItemDiscountValue(
                          e.target.value.replace(/^0+(?=\d)/, '')
                        )
                      }
                      className="w-full px-3 py-2 text-xs font-mono-tabular border border-zinc-300 bg-white disabled:bg-zinc-100"
                    />
                  </div>
                </div>

                <div className="pt-1">
                  <label className="flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={itemIsNewArrival}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setItemIsNewArrival(checked);
                        if (!checked) {
                          setItemShowInHomeNewArrivals(false);
                        }
                      }}
                      className="w-4 h-4 accent-zinc-950 cursor-pointer"
                    />
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-950">
                      Show in New Arrivals (
                      {itemDept === 'kids'
                        ? '/new-arrivals/kids'
                        : '/new-arrivals/women'}
                      )
                    </span>
                  </label>
                  <p className="text-[11px] text-zinc-500 mt-0.5 pl-6">
                    Keep checked to showcase this item in{' '}
                    {itemDept === 'kids'
                      ? 'New Arrival (Kids) (/new-arrivals/kids)'
                      : 'New Arrivals (Women) (/new-arrivals/women)'}{' '}
                    in addition to its selected Category ({itemCategory}).
                  </p>
                </div>

                {/* Homepage Merchandising Controls for New Product */}
                <div className="pt-2 border-t border-zinc-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-950">
                      Homepage Merchandising &amp; Display Order (/home)
                    </span>
                    <span className="text-[10px] font-mono-tabular uppercase text-zinc-500">
                      Synced to Cloudflare D1
                    </span>
                  </div>

                  {/* 1. Homepage "New Arrivals" Carousel Toggle + Order Number */}
                  <div className="p-2.5 bg-white border border-zinc-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <label
                      className={`flex items-start sm:items-center gap-2.5 select-none ${
                        itemIsNewArrival
                          ? 'cursor-pointer'
                          : 'cursor-not-allowed opacity-60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!itemIsNewArrival}
                        checked={Boolean(
                          itemIsNewArrival && itemShowInHomeNewArrivals
                        )}
                        onChange={(e) => {
                          if (!itemIsNewArrival) return;
                          setItemShowInHomeNewArrivals(e.target.checked);
                        }}
                        className="w-4 h-4 mt-0.5 sm:mt-0 accent-zinc-950 cursor-pointer shrink-0 disabled:cursor-not-allowed"
                      />
                      <div>
                        <span className="block text-xs font-bold uppercase tracking-wider text-zinc-950">
                          Show in Homepage &ldquo;New Arrivals&rdquo; Carousel (
                          {itemDept === 'kids' ? 'Kids' : 'Women'})
                        </span>
                        <span className="block text-[11px] text-zinc-500">
                          {itemIsNewArrival
                            ? 'Set order # (1 = first, 2 = second, 3 = third...) in Homepage New Arrivals.'
                            : 'Requires "Show in New Arrivals" above to be ON.'}
                        </span>
                      </div>
                    </label>
                    <div className="flex items-center gap-1.5 self-start sm:self-center shrink-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                        Order #:
                      </span>
                      <input
                        type="number"
                        min="1"
                        disabled={
                          !itemIsNewArrival || !itemShowInHomeNewArrivals
                        }
                        aria-label="New Product Homepage New Arrivals Order Number"
                        placeholder="1, 2, 3..."
                        value={itemHomeNewArrivalsOrder}
                        onChange={(e) =>
                          setItemHomeNewArrivalsOrder(
                            e.target.value.replace(/^0+(?=\d)/, '')
                          )
                        }
                        className="w-16 px-2 py-1 text-xs font-mono-tabular font-bold text-center bg-white border border-zinc-300 disabled:bg-zinc-100 disabled:text-zinc-400"
                      />
                    </div>
                  </div>

                  {/* 2. Homepage Section 2 Women Category Cover Photo Toggle (Exclusive 1-Per-Category) */}
                  {(() => {
                    const homeCatTile =
                      itemDept === 'women'
                        ? normalizeHomeWomenCategoryTile(itemCategory)
                        : null;
                    if (!homeCatTile) return null;
                    return (
                      <div className="p-2.5 bg-white border border-zinc-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <label className="flex items-start sm:items-center gap-2.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={itemIsHomeCategoryCover}
                            onChange={(e) =>
                              setItemIsHomeCategoryCover(e.target.checked)
                            }
                            className="w-4 h-4 mt-0.5 sm:mt-0 accent-zinc-950 cursor-pointer shrink-0"
                          />
                          <div>
                            <span className="block text-xs font-bold uppercase tracking-wider text-zinc-950">
                              Use as Homepage &ldquo;Women&rsquo;s {homeCatTile}
                              &rdquo; Category Cover Photo
                            </span>
                            <span className="block text-[11px] text-zinc-500">
                              1 product per category. Turning this ON replaces
                              the previous Homepage Women&rsquo;s {homeCatTile}{' '}
                              cover card.
                            </span>
                          </div>
                        </label>
                      </div>
                    );
                  })()}

                  {/* 3. Homepage "Bags Collection" Carousel Toggle + Order Number (Only Appears on Bags Products) */}
                  {isBagCategory(itemCategory) && (
                    <div className="p-2.5 bg-white border border-zinc-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <label className="flex items-start sm:items-center gap-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={itemShowInHomeBags}
                          onChange={(e) =>
                            setItemShowInHomeBags(e.target.checked)
                          }
                          className="w-4 h-4 mt-0.5 sm:mt-0 accent-zinc-950 cursor-pointer shrink-0"
                        />
                        <div>
                          <span className="block text-xs font-bold uppercase tracking-wider text-zinc-950">
                            Show in Homepage &ldquo;Bags Collection&rdquo;
                            Carousel
                          </span>
                          <span className="block text-[11px] text-zinc-500">
                            Set order # (1 = first, 2 = second, 3 = third...) in
                            Homepage Bags Collection.
                          </span>
                        </div>
                      </label>
                      <div className="flex items-center gap-1.5 self-start sm:self-center shrink-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                          Order #:
                        </span>
                        <input
                          type="number"
                          min="1"
                          disabled={!itemShowInHomeBags}
                          aria-label="New Product Homepage Bags Collection Order Number"
                          placeholder="1, 2, 3..."
                          value={itemHomeBagsOrder}
                          onChange={(e) =>
                            setItemHomeBagsOrder(
                              e.target.value.replace(/^0+(?=\d)/, '')
                            )
                          }
                          className="w-16 px-2 py-1 text-xs font-mono-tabular font-bold text-center bg-white border border-zinc-300 disabled:bg-zinc-100 disabled:text-zinc-400"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-900 mb-1">
                    Department *
                  </label>
                  <select
                    value={itemDept}
                    onChange={(e) => {
                      const nextDept = e.target.value as Department;
                      setItemDept(nextDept);
                      if (nextDept === 'kids') {
                        setItemIsFullSet(false);
                        setLinkTwoSetPieces(false);
                      }
                      const firstCat = getCategoriesByDepartment(
                        categories,
                        nextDept
                      )[0];
                      if (firstCat) setItemCategory(firstCat.name);
                      if (nextDept === 'kids') {
                        handleSizeTypeChange(
                          firstCat?.name.toLowerCase().includes('1 to 5')
                            ? 'months'
                            : 'years'
                        );
                      }
                    }}
                    className="w-full px-3 py-2 text-xs border border-zinc-300 bg-white uppercase"
                  >
                    <option value="women">Women</option>
                    <option value="kids">Kids</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-900 mb-1">
                    Category *
                  </label>
                  <select
                    value={itemCategory}
                    onChange={(e) => {
                      const val = e.target.value;
                      setItemCategory(val);
                      const isFS = val.trim().toLowerCase() === 'full set';
                      setItemIsFullSet(isFS);
                      if (isFS && allStandaloneProducts.length > 0) {
                        const defaultP1 =
                          products.find((p) => p.id === setPiece1ProductId) ||
                          allStandaloneProducts[0];
                        const defaultP2 =
                          products.find((p) => p.id === setPiece2ProductId) ||
                          allStandaloneProducts[1] ||
                          allStandaloneProducts[0];
                        if (defaultP1 && !setPiece1ProductId) {
                          handleSelectSetPieceProduct(1, defaultP1.id);
                        }
                        if (defaultP2 && !setPiece2ProductId) {
                          handleSelectSetPieceProduct(2, defaultP2.id);
                        }
                      }
                    }}
                    className="w-full px-3 py-2 text-xs border border-zinc-300 bg-white"
                  >
                    {deptCategories.map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-900 mb-1">
                    Aesthetic Style
                  </label>
                  <select
                    value={itemStyle}
                    onChange={(e) => setItemStyle(e.target.value as StyleType)}
                    className="w-full px-3 py-2 text-xs border border-zinc-300 bg-white"
                  >
                    <option value="Classic">Classic</option>
                    <option value="Sport Chic">Sport Chic</option>
                    <option value="Fine Leather">Fine Leather</option>
                    <option value="Suede">Suede</option>
                    <option value="Fur">Fur</option>
                    <option value="Accessories">Accessories</option>
                  </select>
                </div>
              </div>

              {/* UP TO 4 PRODUCT IMAGE URLS */}
              <div className="p-3 sm:p-3.5 bg-zinc-50 border border-zinc-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-900">
                    <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Product Image URLs (Add 1 up to 4 Image URLs)</span>
                  </label>
                  <span className="text-[10px] text-zinc-500 uppercase tracking-wider">
                    4:5 Ratio · Smart Image Optimization
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-600 mb-0.5">
                      1. Primary Image URL
                    </span>
                    <div className="flex flex-col sm:flex-row sm:items-start gap-1.5">
                      <input
                        type="text"
                        value={itemUrl}
                        onChange={(e) => setItemUrl(e.target.value)}
                        placeholder="https://... (Main Front View)"
                        aria-label="Primary Product Image URL 1"
                        className="w-full sm:flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                      />
                      <div className="flex flex-wrap items-center justify-end gap-1.5 w-full sm:w-auto shrink-0">
                        <R2ImageUploadButton
                          label={
                            itemUrl.trim() ? 'Replace Photo' : 'Upload Photo'
                          }
                          ariaLabel="Upload Photo for Primary Image URL 1"
                          previousUrlToCleanup={itemUrl}
                          onUploaded={(url) => setItemUrl(url)}
                        />
                        {Boolean(itemUrl.trim()) && (
                          <button
                            type="button"
                            onClick={() =>
                              setImagePendingDelete({
                                label: 'New Item Primary Image #1',
                                imageUrl: itemUrl,
                                onConfirm: () => setItemUrl(''),
                              })
                            }
                            aria-label="Delete Primary Image URL 1"
                            title="Delete this image"
                            className="px-2.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-600 mb-0.5">
                      2. Image URL #2 (Optional)
                    </span>
                    <div className="flex flex-col sm:flex-row sm:items-start gap-1.5">
                      <input
                        type="text"
                        value={itemUrl2}
                        onChange={(e) => setItemUrl2(e.target.value)}
                        placeholder="https://... (Second Angle / Detail)"
                        aria-label="Product Image URL 2"
                        className="w-full sm:flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                      />
                      <div className="flex flex-wrap items-center justify-end gap-1.5 w-full sm:w-auto shrink-0">
                        <R2ImageUploadButton
                          label={
                            itemUrl2.trim() ? 'Replace Photo' : 'Upload Photo'
                          }
                          ariaLabel="Upload Photo for Image URL 2"
                          previousUrlToCleanup={itemUrl2}
                          onUploaded={(url) => setItemUrl2(url)}
                        />
                        {Boolean(itemUrl2.trim()) && (
                          <button
                            type="button"
                            onClick={() =>
                              setImagePendingDelete({
                                label: 'New Item Image #2',
                                imageUrl: itemUrl2,
                                onConfirm: () => setItemUrl2(''),
                              })
                            }
                            aria-label="Delete Image URL 2"
                            title="Delete this image"
                            className="px-2.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-600 mb-0.5">
                      3. Image URL #3 (Optional)
                    </span>
                    <div className="flex flex-col sm:flex-row sm:items-start gap-1.5">
                      <input
                        type="text"
                        value={itemUrl3}
                        onChange={(e) => setItemUrl3(e.target.value)}
                        placeholder="https://... (Third Angle / Back)"
                        aria-label="Product Image URL 3"
                        className="w-full sm:flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                      />
                      <div className="flex flex-wrap items-center justify-end gap-1.5 w-full sm:w-auto shrink-0">
                        <R2ImageUploadButton
                          label={
                            itemUrl3.trim() ? 'Replace Photo' : 'Upload Photo'
                          }
                          ariaLabel="Upload Photo for Image URL 3"
                          previousUrlToCleanup={itemUrl3}
                          onUploaded={(url) => setItemUrl3(url)}
                        />
                        {Boolean(itemUrl3.trim()) && (
                          <button
                            type="button"
                            onClick={() =>
                              setImagePendingDelete({
                                label: 'New Item Image #3',
                                imageUrl: itemUrl3,
                                onConfirm: () => setItemUrl3(''),
                              })
                            }
                            aria-label="Delete Image URL 3"
                            title="Delete this image"
                            className="px-2.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-600 mb-0.5">
                      4. Image URL #4 (Optional)
                    </span>
                    <div className="flex flex-col sm:flex-row sm:items-start gap-1.5">
                      <input
                        type="text"
                        value={itemUrl4}
                        onChange={(e) => setItemUrl4(e.target.value)}
                        placeholder="https://... (Fourth Angle / Lookbook)"
                        aria-label="Product Image URL 4"
                        className="w-full sm:flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                      />
                      <div className="flex flex-wrap items-center justify-end gap-1.5 w-full sm:w-auto shrink-0">
                        <R2ImageUploadButton
                          label={
                            itemUrl4.trim() ? 'Replace Photo' : 'Upload Photo'
                          }
                          ariaLabel="Upload Photo for Image URL 4"
                          previousUrlToCleanup={itemUrl4}
                          onUploaded={(url) => setItemUrl4(url)}
                        />
                        {Boolean(itemUrl4.trim()) && (
                          <button
                            type="button"
                            onClick={() =>
                              setImagePendingDelete({
                                label: 'New Item Image #4',
                                imageUrl: itemUrl4,
                                onConfirm: () => setItemUrl4(''),
                              })
                            }
                            aria-label="Delete Image URL 4"
                            title="Delete this image"
                            className="px-2.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2-PIECE WOMEN FULL SET ITEM & COLOR SELECTOR */}
              {isFullSetCategorySelected && (
                <div
                  data-testid="full-set-builder-section"
                  className="p-4 bg-zinc-50 border-2 border-zinc-950 space-y-4"
                >
                  <div className="border-b border-zinc-200 pb-2.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-zinc-950">
                      <Layers className="w-4 h-4" />
                      <span>
                        2-Piece Full Set Configuration (Select Shirt/Top &amp;
                        Trousers/Bottom from Women Categories)
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-600 mt-1">
                      Select a Women category first, then choose the specific
                      product in that category. Size types, sizes, colors,
                      materials, and live inventory are automatically inherited
                      from the two selected store products below. When a customer
                      purchases this Full Set, stock is deducted from each linked
                      product in its original category.
                    </p>
                  </div>

                  {/* PIECE 1 SELECTOR (e.g. Shirt / Top / Jacket) */}
                  {(() => {
                    const p1Pool =
                      womenStandaloneProducts.length > 0
                        ? womenStandaloneProducts
                        : allStandaloneProducts;
                    const effectiveP1Cat =
                      setPiece1Category ||
                      products.find((p) => p.id === setPiece1ProductId)
                        ?.category ||
                      womenCategories[0]?.name ||
                      p1Pool[0]?.category ||
                      '';
                    const p1ProductsForCat = p1Pool.filter(
                      (p) =>
                        p.category.trim().toLowerCase() ===
                        effectiveP1Cat.trim().toLowerCase()
                    );
                    const p1Id =
                      setPiece1ProductId &&
                      p1ProductsForCat.some((p) => p.id === setPiece1ProductId)
                        ? setPiece1ProductId
                        : p1ProductsForCat[0]?.id || p1Pool[0]?.id || '';
                    const prod1 = products.find((p) => p.id === p1Id);
                    const p1HasColors =
                      Boolean(prod1?.hasColors) &&
                      Array.isArray(prod1?.colorVariants) &&
                      prod1!.colorVariants!.length > 0;
                    const activeP1Colors = p1HasColors
                      ? setPiece1Colors.length > 0
                        ? setPiece1Colors
                        : [prod1!.colorVariants![0].colorName]
                      : [];

                    return (
                      <div className="p-3.5 bg-white border border-zinc-300 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-950">
                            1. Select First Item (e.g. Shirt / Top / Jacket)
                          </span>
                          {prod1 && (
                            <span className="text-[10px] font-mono-tabular uppercase text-zinc-500">
                              {prod1.garmentCode
                                ? `${formatGarmentCodeRef(prod1.garmentCode)} · `
                                : ''}
                              Category: {prod1.category} · Sizes:{' '}
                              {prod1.sizes.join(', ')}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                              Choose Category (Women Only) *
                            </label>
                            <select
                              aria-label="Select Full Set Piece 1 Category"
                              value={effectiveP1Cat}
                              onChange={(e) => {
                                const newCat = e.target.value;
                                setSetPiece1Category(newCat);
                                const matchingProds = p1Pool.filter(
                                  (p) =>
                                    p.category.trim().toLowerCase() ===
                                    newCat.trim().toLowerCase()
                                );
                                if (matchingProds.length > 0) {
                                  handleSelectSetPieceProduct(
                                    1,
                                    matchingProds[0].id
                                  );
                                }
                              }}
                              className="w-full px-2.5 py-2 text-xs bg-white border border-zinc-300"
                            >
                              {womenCategories.map((wc) => (
                                <option key={wc.id} value={wc.name}>
                                  {wc.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                              Choose Product in Category *
                            </label>
                            <select
                              aria-label="Select Full Set Piece 1 Product"
                              value={p1Id}
                              onChange={(e) =>
                                handleSelectSetPieceProduct(1, e.target.value)
                              }
                              className="w-full px-2.5 py-2 text-xs bg-white border border-zinc-300"
                            >
                              {p1ProductsForCat.length > 0 ? (
                                p1ProductsForCat.map((sp) => (
                                  <option key={sp.id} value={sp.id}>
                                    {sp.name}
                                    {sp.garmentCode
                                      ? ` (${formatGarmentCodeRef(sp.garmentCode)})`
                                      : ''}{' '}
                                    (${sp.price})
                                  </option>
                                ))
                              ) : (
                                <option value="">
                                  No products in this category
                                </option>
                              )}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                              Piece 1 Label on Website (e.g. Shirt / Top)
                            </label>
                            <input
                              type="text"
                              value={setPiece1Label}
                              onChange={(e) =>
                                setSetPiece1Label(e.target.value)
                              }
                              placeholder="e.g. Shirt / Top / Jacket"
                              className="w-full px-2.5 py-2 text-xs bg-white border border-zinc-300"
                            />
                          </div>
                        </div>

                        {p1HasColors && prod1?.colorVariants && (
                          <div className="p-3 bg-zinc-50 border border-zinc-200 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-800">
                                Select Colors of &ldquo;{prod1.name}&rdquo; to
                                Appear in Full Set (Defaults to 1st color if
                                none selected):
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setSetPiece1Colors(
                                    prod1.colorVariants!.map((v) => v.colorName)
                                  )
                                }
                                className="px-2.5 py-1 bg-zinc-900 text-white text-[10px] font-bold uppercase cursor-pointer"
                              >
                                Select All Colors
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {prod1.colorVariants.map((cv) => {
                                const isSelected = activeP1Colors.some(
                                  (c) =>
                                    c.trim().toLowerCase() ===
                                    cv.colorName.trim().toLowerCase()
                                );
                                return (
                                  <button
                                    key={cv.colorName}
                                    type="button"
                                    onClick={() => {
                                      const exists = activeP1Colors.some(
                                        (c) =>
                                          c.trim().toLowerCase() ===
                                          cv.colorName.trim().toLowerCase()
                                      );
                                      const next = exists
                                        ? activeP1Colors.filter(
                                            (c) =>
                                              c.trim().toLowerCase() !==
                                              cv.colorName.trim().toLowerCase()
                                          )
                                        : [...activeP1Colors, cv.colorName];
                                      setSetPiece1Colors(
                                        next.length > 0
                                          ? next
                                          : [prod1.colorVariants![0].colorName]
                                      );
                                    }}
                                    className={`px-2.5 py-1 text-[10px] font-bold uppercase border flex items-center gap-1.5 cursor-pointer ${
                                      isSelected
                                        ? 'bg-zinc-950 text-white border-zinc-950'
                                        : 'bg-white text-zinc-700 border-zinc-300'
                                    }`}
                                  >
                                    <span
                                      className="w-2.5 h-2.5 rounded-full border border-zinc-400 shrink-0"
                                      style={{
                                        backgroundColor:
                                          cv.colorHex ||
                                          getColorSwatchHex(cv.colorName),
                                      }}
                                    />
                                    <span>{cv.colorName}</span>
                                    {isSelected && (
                                      <Check className="w-2.5 h-2.5" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* PIECE 2 SELECTOR (e.g. Trousers / Pants / Skirt) */}
                  {(() => {
                    const p2Pool =
                      womenStandaloneProducts.length > 0
                        ? womenStandaloneProducts
                        : allStandaloneProducts;
                    const effectiveP2Cat =
                      setPiece2Category ||
                      products.find((p) => p.id === setPiece2ProductId)
                        ?.category ||
                      womenCategories[1]?.name ||
                      womenCategories[0]?.name ||
                      p2Pool[0]?.category ||
                      '';
                    const p2ProductsForCat = p2Pool.filter(
                      (p) =>
                        p.category.trim().toLowerCase() ===
                        effectiveP2Cat.trim().toLowerCase()
                    );
                    const p2Id =
                      setPiece2ProductId &&
                      p2ProductsForCat.some((p) => p.id === setPiece2ProductId)
                        ? setPiece2ProductId
                        : p2ProductsForCat[0]?.id ||
                          p2Pool[1]?.id ||
                          p2Pool[0]?.id ||
                          '';
                    const prod2 = products.find((p) => p.id === p2Id);
                    const p2HasColors =
                      Boolean(prod2?.hasColors) &&
                      Array.isArray(prod2?.colorVariants) &&
                      prod2!.colorVariants!.length > 0;
                    const activeP2Colors = p2HasColors
                      ? setPiece2Colors.length > 0
                        ? setPiece2Colors
                        : [prod2!.colorVariants![0].colorName]
                      : [];

                    return (
                      <div className="p-3.5 bg-white border border-zinc-300 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-950">
                            2. Select Second Item (e.g. Trousers / Pants /
                            Skirt)
                          </span>
                          {prod2 && (
                            <span className="text-[10px] font-mono-tabular uppercase text-zinc-500">
                              {prod2.garmentCode
                                ? `${formatGarmentCodeRef(prod2.garmentCode)} · `
                                : ''}
                              Category: {prod2.category} · Sizes:{' '}
                              {prod2.sizes.join(', ')}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                              Choose Category (Women Only) *
                            </label>
                            <select
                              aria-label="Select Full Set Piece 2 Category"
                              value={effectiveP2Cat}
                              onChange={(e) => {
                                const newCat = e.target.value;
                                setSetPiece2Category(newCat);
                                const matchingProds = p2Pool.filter(
                                  (p) =>
                                    p.category.trim().toLowerCase() ===
                                    newCat.trim().toLowerCase()
                                );
                                if (matchingProds.length > 0) {
                                  handleSelectSetPieceProduct(
                                    2,
                                    matchingProds[0].id
                                  );
                                }
                              }}
                              className="w-full px-2.5 py-2 text-xs bg-white border border-zinc-300"
                            >
                              {womenCategories.map((wc) => (
                                <option key={wc.id} value={wc.name}>
                                  {wc.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                              Choose Product in Category *
                            </label>
                            <select
                              aria-label="Select Full Set Piece 2 Product"
                              value={p2Id}
                              onChange={(e) =>
                                handleSelectSetPieceProduct(2, e.target.value)
                              }
                              className="w-full px-2.5 py-2 text-xs bg-white border border-zinc-300"
                            >
                              {p2ProductsForCat.length > 0 ? (
                                p2ProductsForCat.map((sp) => (
                                  <option key={sp.id} value={sp.id}>
                                    {sp.name}
                                    {sp.garmentCode
                                      ? ` (${formatGarmentCodeRef(sp.garmentCode)})`
                                      : ''}{' '}
                                    (${sp.price})
                                  </option>
                                ))
                              ) : (
                                <option value="">
                                  No products in this category
                                </option>
                              )}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                              Piece 2 Label on Website (e.g. Trousers / Bottom)
                            </label>
                            <input
                              type="text"
                              value={setPiece2Label}
                              onChange={(e) =>
                                setSetPiece2Label(e.target.value)
                              }
                              placeholder="e.g. Trousers / Pants / Skirt"
                              className="w-full px-2.5 py-2 text-xs bg-white border border-zinc-300"
                            />
                          </div>
                        </div>

                        {p2HasColors && prod2?.colorVariants && (
                          <div className="p-3 bg-zinc-50 border border-zinc-200 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-800">
                                Select Colors of &ldquo;{prod2.name}&rdquo; to
                                Appear in Full Set (Defaults to 1st color if
                                none selected):
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setSetPiece2Colors(
                                    prod2.colorVariants!.map((v) => v.colorName)
                                  )
                                }
                                className="px-2.5 py-1 bg-zinc-900 text-white text-[10px] font-bold uppercase cursor-pointer"
                              >
                                Select All Colors
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {prod2.colorVariants.map((cv) => {
                                const isSelected = activeP2Colors.some(
                                  (c) =>
                                    c.trim().toLowerCase() ===
                                    cv.colorName.trim().toLowerCase()
                                );
                                return (
                                  <button
                                    key={cv.colorName}
                                    type="button"
                                    onClick={() => {
                                      const exists = activeP2Colors.some(
                                        (c) =>
                                          c.trim().toLowerCase() ===
                                          cv.colorName.trim().toLowerCase()
                                      );
                                      const next = exists
                                        ? activeP2Colors.filter(
                                            (c) =>
                                              c.trim().toLowerCase() !==
                                              cv.colorName.trim().toLowerCase()
                                          )
                                        : [...activeP2Colors, cv.colorName];
                                      setSetPiece2Colors(
                                        next.length > 0
                                          ? next
                                          : [prod2.colorVariants![0].colorName]
                                      );
                                    }}
                                    className={`px-2.5 py-1 text-[10px] font-bold uppercase border flex items-center gap-1.5 cursor-pointer ${
                                      isSelected
                                        ? 'bg-zinc-950 text-white border-zinc-950'
                                        : 'bg-white text-zinc-700 border-zinc-300'
                                    }`}
                                  >
                                    <span
                                      className="w-2.5 h-2.5 rounded-full border border-zinc-400 shrink-0"
                                      style={{
                                        backgroundColor:
                                          cv.colorHex ||
                                          getColorSwatchHex(cv.colorName),
                                      }}
                                    />
                                    <span>{cv.colorName}</span>
                                    {isSelected && (
                                      <Check className="w-2.5 h-2.5" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* OPTIONAL PIECE 3 SELECTOR */}
                  {!hasThirdSetPiece ? (
                    <button
                      type="button"
                      onClick={() => {
                        setHasThirdSetPiece(true);
                        const p3Pool =
                          womenStandaloneProducts.length > 0
                            ? womenStandaloneProducts
                            : allStandaloneProducts;
                        const defaultP3 =
                          products.find((p) => p.id === setPiece3ProductId) ||
                          p3Pool[2] ||
                          p3Pool[0];
                        if (defaultP3 && !setPiece3ProductId) {
                          handleSelectSetPieceProduct(3, defaultP3.id);
                        }
                      }}
                      className="w-full py-2.5 px-3 bg-white hover:bg-zinc-100 text-zinc-950 border border-dashed border-zinc-400 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Add Optional 3rd Piece to Full Set</span>
                    </button>
                  ) : (
                    (() => {
                      const p3Pool =
                        womenStandaloneProducts.length > 0
                          ? womenStandaloneProducts
                          : allStandaloneProducts;
                      const effectiveP3Cat =
                        setPiece3Category ||
                        products.find((p) => p.id === setPiece3ProductId)
                          ?.category ||
                        womenCategories[2]?.name ||
                        womenCategories[0]?.name ||
                        p3Pool[0]?.category ||
                        '';
                      const p3ProductsForCat = p3Pool.filter(
                        (p) =>
                          p.category.trim().toLowerCase() ===
                          effectiveP3Cat.trim().toLowerCase()
                      );
                      const p3Id =
                        setPiece3ProductId &&
                        p3ProductsForCat.some(
                          (p) => p.id === setPiece3ProductId
                        )
                          ? setPiece3ProductId
                          : p3ProductsForCat[0]?.id ||
                            p3Pool[2]?.id ||
                            p3Pool[0]?.id ||
                            '';
                      const prod3 = products.find((p) => p.id === p3Id);
                      const p3HasColors =
                        Boolean(prod3?.hasColors) &&
                        Array.isArray(prod3?.colorVariants) &&
                        prod3!.colorVariants!.length > 0;
                      const activeP3Colors = p3HasColors
                        ? setPiece3Colors.length > 0
                          ? setPiece3Colors
                          : [prod3!.colorVariants![0].colorName]
                        : [];

                      return (
                        <div className="p-3.5 bg-white border border-zinc-300 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-950">
                              3. Select Third Item (Optional 3rd Piece)
                            </span>
                            <div className="flex items-center gap-2">
                              {prod3 && (
                                <span className="text-[10px] font-mono-tabular uppercase text-zinc-500">
                                  Category: {prod3.category} · Sizes:{' '}
                                  {prod3.sizes.join(', ')}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setHasThirdSetPiece(false)}
                                className="px-2 py-0.5 bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold uppercase cursor-pointer flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Remove 3rd Piece</span>
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                                Choose Category (Women Only) *
                              </label>
                              <select
                                aria-label="Select Full Set Piece 3 Category"
                                value={effectiveP3Cat}
                                onChange={(e) => {
                                  const newCat = e.target.value;
                                  setSetPiece3Category(newCat);
                                  const matchingProds = p3Pool.filter(
                                    (p) =>
                                      p.category.trim().toLowerCase() ===
                                      newCat.trim().toLowerCase()
                                  );
                                  if (matchingProds.length > 0) {
                                    handleSelectSetPieceProduct(
                                      3,
                                      matchingProds[0].id
                                    );
                                  }
                                }}
                                className="w-full px-2.5 py-2 text-xs bg-white border border-zinc-300"
                              >
                                {womenCategories.map((wc) => (
                                  <option key={wc.id} value={wc.name}>
                                    {wc.name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                                Choose Product in Category *
                              </label>
                              <select
                                aria-label="Select Full Set Piece 3 Product"
                                value={p3Id}
                                onChange={(e) =>
                                  handleSelectSetPieceProduct(3, e.target.value)
                                }
                                className="w-full px-2.5 py-2 text-xs bg-white border border-zinc-300"
                              >
                                {p3ProductsForCat.length > 0 ? (
                                  p3ProductsForCat.map((sp) => (
                                    <option key={sp.id} value={sp.id}>
                                      {sp.name} (${sp.price})
                                    </option>
                                  ))
                                ) : (
                                  <option value="">
                                    No products in this category
                                  </option>
                                )}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-1">
                                Piece 3 Label on Website
                              </label>
                              <input
                                type="text"
                                value={setPiece3Label}
                                onChange={(e) =>
                                  setSetPiece3Label(e.target.value)
                                }
                                placeholder="e.g. Jacket / Belt / Bag"
                                className="w-full px-2.5 py-2 text-xs bg-white border border-zinc-300"
                              />
                            </div>
                          </div>

                          {p3HasColors && prod3?.colorVariants && (
                            <div className="p-3 bg-zinc-50 border border-zinc-200 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-800">
                                  Select Colors of &ldquo;{prod3.name}&rdquo; to
                                  Appear in Full Set (Defaults to 1st color if
                                  none selected):
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSetPiece3Colors(
                                      prod3.colorVariants!.map(
                                        (v) => v.colorName
                                      )
                                    )
                                  }
                                  className="px-2.5 py-1 bg-zinc-900 text-white text-[10px] font-bold uppercase cursor-pointer"
                                >
                                  Select All Colors
                                </button>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {prod3.colorVariants.map((cv) => {
                                  const isSelected = activeP3Colors.some(
                                    (c) =>
                                      c.trim().toLowerCase() ===
                                      cv.colorName.trim().toLowerCase()
                                  );
                                  return (
                                    <button
                                      key={cv.colorName}
                                      type="button"
                                      onClick={() => {
                                        const exists = activeP3Colors.some(
                                          (c) =>
                                            c.trim().toLowerCase() ===
                                            cv.colorName.trim().toLowerCase()
                                        );
                                        const next = exists
                                          ? activeP3Colors.filter(
                                              (c) =>
                                                c.trim().toLowerCase() !==
                                                cv.colorName
                                                  .trim()
                                                  .toLowerCase()
                                            )
                                          : [...activeP3Colors, cv.colorName];
                                        setSetPiece3Colors(
                                          next.length > 0
                                            ? next
                                            : [
                                                prod3.colorVariants![0]
                                                  .colorName,
                                              ]
                                        );
                                      }}
                                      className={`px-2.5 py-1 text-[10px] font-bold uppercase border flex items-center gap-1.5 cursor-pointer ${
                                        isSelected
                                          ? 'bg-zinc-950 text-white border-zinc-950'
                                          : 'bg-white text-zinc-700 border-zinc-300'
                                      }`}
                                    >
                                      <span
                                        className="w-2.5 h-2.5 rounded-full border border-zinc-400 shrink-0"
                                        style={{
                                          backgroundColor:
                                            cv.colorHex ||
                                            getColorSwatchHex(cv.colorName),
                                        }}
                                      />
                                      <span>{cv.colorName}</span>
                                      {isSelected && (
                                        <Check className="w-2.5 h-2.5" />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()
                  )}
                </div>
              )}

              {/* MULTI-COLOR TOGGLE & CONFIG (Hidden when Full Set is selected) */}
              {!isFullSetCategorySelected && (
                <div className="p-4 bg-zinc-50 border border-zinc-300 space-y-4">
                  <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5">
                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={itemHasColors}
                        onChange={(e) => setItemHasColors(e.target.checked)}
                        className="w-4 h-4 accent-zinc-950 cursor-pointer"
                      />
                      <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-zinc-950">
                        <Palette className="w-4 h-4" />
                        <span>
                          Product Has Multiple Colors (Configure Sizes &amp;
                          Quantities Under Each Color)
                        </span>
                      </span>
                    </label>
                  </div>

                  {itemHasColors && (
                    <div className="space-y-4">
                      {/* Preset & Custom Color Swatch Selector */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {allColors.map((colName) => {
                          const existingDraft = draftColors.find(
                            (c) =>
                              c.colorName.toLowerCase() ===
                              colName.toLowerCase()
                          );
                          const checked = Boolean(existingDraft);
                          const hex =
                            existingDraft?.colorHex ||
                            customColorHexMap[colName.toLowerCase()] ||
                            getColorSwatchHex(colName);
                          return (
                            <button
                              key={colName}
                              type="button"
                              onClick={() => {
                                setItemHasColors(true);
                                toggleDraftColor(colName, hex);
                              }}
                              className={`px-2.5 py-2 text-xs font-medium border text-left flex items-center justify-between transition-colors cursor-pointer ${
                                checked
                                  ? 'bg-zinc-950 text-white border-zinc-950 font-bold'
                                  : 'bg-white text-zinc-800 border-zinc-300'
                              }`}
                            >
                              <span className="flex items-center gap-2 truncate">
                                <span
                                  className="w-3.5 h-3.5 border border-zinc-400 shrink-0"
                                  style={{ backgroundColor: hex }}
                                />
                                <span className="truncate">{colName}</span>
                              </span>
                              {checked && <Check className="w-3 h-3" />}
                            </button>
                          );
                        })}
                      </div>

                      {/* ADD NEW COLOR NAME, HEX CODE, OR PICK FROM COLOR PALETTE */}
                      <div className="p-3.5 bg-white border border-zinc-300 space-y-2.5">
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-zinc-900">
                          Add New Color (Name, Hex Code, or Color Palette):
                        </span>
                        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={newColorInput}
                            onChange={(e) => setNewColorInput(e.target.value)}
                            placeholder="Color Name (e.g. Emerald, Camel, Bordeaux)..."
                            aria-label="New custom color name"
                            className="w-full sm:flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                          />
                          <div className="flex items-center gap-1.5 justify-between sm:justify-start">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="color"
                                value={
                                  /^#([0-9A-Fa-f]{6})$/.test(newColorHexInput)
                                    ? newColorHexInput
                                    : '#3D4F2F'
                                }
                                onChange={(e) =>
                                  setNewColorHexInput(e.target.value)
                                }
                                aria-label="Pick color from palette wheel"
                                title="Click to open Color Palette Picker"
                                className="w-8 h-8 p-0.5 bg-white border border-zinc-300 cursor-pointer shrink-0"
                              />
                              <input
                                type="text"
                                value={newColorHexInput}
                                onChange={(e) =>
                                  setNewColorHexInput(e.target.value)
                                }
                                placeholder="#HEX (e.g. #3D4F2F)"
                                aria-label="New custom color hex code"
                                className="w-28 px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-zinc-300"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAddAndCheckCustomColor()}
                              className="px-3.5 py-1.5 bg-zinc-950 text-white text-xs font-bold uppercase tracking-wider cursor-pointer hover:bg-zinc-800 whitespace-nowrap shrink-0"
                            >
                              + Add Color
                            </button>
                          </div>
                        </div>

                        {/* Quick Clickable Color Palette Swatches */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[10px] font-bold uppercase text-zinc-500 mr-1">
                            Color Palette:
                          </span>
                          {LUXURY_PALETTE_SWATCHES.map((sw) => (
                            <button
                              key={sw.hex}
                              type="button"
                              title={`${sw.name} (${sw.hex})`}
                              onClick={() => {
                                if (!newColorInput.trim()) {
                                  setNewColorInput(sw.name);
                                }
                                setNewColorHexInput(sw.hex);
                              }}
                              className="flex items-center gap-1 px-2 py-0.5 text-[10px] bg-zinc-50 hover:bg-zinc-100 border border-zinc-300 cursor-pointer"
                            >
                              <span
                                className="w-3 h-3 border border-zinc-400 shrink-0"
                                style={{ backgroundColor: sw.hex }}
                              />
                              <span className="text-zinc-800">{sw.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* CONFIGURE EACH SELECTED COLOR (4 Photos + 3 Size Types + Custom Size + Quantities) */}
                      {draftColors.map((dc, idx) => {
                        const hex =
                          dc.colorHex ||
                          customColorHexMap[dc.colorName.toLowerCase()] ||
                          getColorSwatchHex(dc.colorName);
                        const presetList = getPresetsForSizeType(dc.sizeType);
                        const gUrls = dc.galleryUrls || ['', '', ''];

                        return (
                          <div
                            key={dc.colorName}
                            className="p-4 bg-white border-2 border-zinc-950 space-y-4"
                          >
                            {/* Color Header & Swatch Hex Picker */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-zinc-200">
                              <div className="flex items-center gap-2">
                                <input
                                  type="color"
                                  value={
                                    /^#([0-9A-Fa-f]{6})$/.test(hex)
                                      ? hex
                                      : '#09090B'
                                  }
                                  onChange={(e) => {
                                    const nextHex = e.target.value;
                                    setCustomColorHexMap((prev) => ({
                                      ...prev,
                                      [dc.colorName.toLowerCase()]: nextHex,
                                    }));
                                    updateDraftColorField(
                                      dc.colorName,
                                      (prev) => ({
                                        ...prev,
                                        colorHex: nextHex,
                                      })
                                    );
                                  }}
                                  title="Adjust color swatch hex"
                                  className="w-6 h-6 p-0.5 bg-white border border-zinc-400 cursor-pointer shrink-0"
                                />
                                <span className="text-xs font-extrabold uppercase text-zinc-950">
                                  {idx + 1}. {dc.colorName}
                                </span>
                                <span className="text-[10px] font-mono-tabular text-zinc-500">
                                  ({hex})
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <div className="flex items-center gap-1.5">
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-600 whitespace-nowrap">
                                    Garment:
                                  </label>
                                  <input
                                    type="text"
                                    value={dc.garmentCode || ''}
                                    onChange={(e) =>
                                      updateDraftColorField(
                                        dc.colorName,
                                        (prev) => ({
                                          ...prev,
                                          garmentCode: e.target.value,
                                        })
                                      )
                                    }
                                    placeholder={
                                      itemGarmentCode.trim()
                                        ? `Default: ${cleanGarmentCode(
                                            itemGarmentCode
                                          )}`
                                        : 'Optional color code'
                                    }
                                    aria-label={`Garment code for new color ${dc.colorName}`}
                                    className="w-36 sm:w-40 px-2 py-1 text-[11px] font-mono-tabular bg-white border border-zinc-300"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => toggleDraftColor(dc.colorName)}
                                  className="text-[10px] font-bold uppercase text-red-600 hover:underline cursor-pointer"
                                >
                                  Remove Color
                                </button>
                              </div>
                            </div>

                            {/* 4 PHOTO UPLOAD SLOTS FOR THIS COLOR */}
                            <div className="p-3 bg-zinc-50 border border-zinc-200 space-y-2.5">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-900">
                                Upload Up to 4 Photos for {dc.colorName} (Photo
                                #1 appears on website card when customer clicks
                                this color; all 4 appear in item pop-up):
                              </div>

                              {/* Slot 1: Primary Color Image */}
                              <div>
                                <span className="block text-[10px] font-bold uppercase text-zinc-700 mb-0.5">
                                  1. Main Color Photo (Shown on Website Card &amp; First in Pop-up) *
                                </span>
                                <div className="flex flex-col sm:flex-row sm:items-start gap-1.5">
                                  <input
                                    type="text"
                                    value={dc.imageUrl}
                                    onChange={(e) =>
                                      updateDraftColorField(
                                        dc.colorName,
                                        (prev) => ({
                                          ...prev,
                                          imageUrl: e.target.value,
                                        })
                                      )
                                    }
                                    placeholder={`1st Image URL for ${dc.colorName} (Main Card Photo)`}
                                    className="w-full sm:flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                                  />
                                  <div className="flex flex-wrap items-center justify-end gap-1.5 w-full sm:w-auto shrink-0">
                                    <R2ImageUploadButton
                                      compact={true}
                                      label={
                                        dc.imageUrl?.trim()
                                          ? 'Replace Photo'
                                          : 'Upload Photo'
                                      }
                                      ariaLabel={`Upload Photo 1 for color ${dc.colorName}`}
                                      previousUrlToCleanup={dc.imageUrl}
                                      onUploaded={(url) =>
                                        updateDraftColorField(
                                          dc.colorName,
                                          (prev) => ({
                                            ...prev,
                                            imageUrl: url,
                                          })
                                        )
                                      }
                                    />
                                    {Boolean(dc.imageUrl?.trim()) && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setImagePendingDelete({
                                            label: `New Item (${dc.colorName} · Photo #1)`,
                                            imageUrl: dc.imageUrl,
                                            onConfirm: () =>
                                              updateDraftColorField(
                                                dc.colorName,
                                                (prev) => ({
                                                  ...prev,
                                                  imageUrl: '',
                                                })
                                              ),
                                          })
                                        }
                                        aria-label={`Delete Photo 1 for color ${dc.colorName}`}
                                        title="Delete this image"
                                        className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                        <span>Delete</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Slots 2, 3, 4: Additional Pop-up Photos for this Color */}
                              {[0, 1, 2].map((gIdx) => (
                                <div key={gIdx}>
                                  <span className="block text-[10px] font-bold uppercase text-zinc-600 mb-0.5">
                                    {gIdx + 2}. Color Photo #{gIdx + 2} (Shown in Item Pop-up Gallery)
                                  </span>
                                  <div className="flex flex-col sm:flex-row sm:items-start gap-1.5">
                                    <input
                                      type="text"
                                      value={gUrls[gIdx] || ''}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        updateDraftColorField(
                                          dc.colorName,
                                          (prev) => {
                                            const nextG = [
                                              ...(prev.galleryUrls || [
                                                '',
                                                '',
                                                '',
                                              ]),
                                            ];
                                            while (nextG.length < 3) {
                                              nextG.push('');
                                            }
                                            nextG[gIdx] = val;
                                            return {
                                              ...prev,
                                              galleryUrls: nextG,
                                            };
                                          }
                                        );
                                      }}
                                      placeholder={`Photo #${gIdx + 2} URL for ${dc.colorName} (Optional)`}
                                      className="w-full sm:flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                                    />
                                    <div className="flex flex-wrap items-center justify-end gap-1.5 w-full sm:w-auto shrink-0">
                                      <R2ImageUploadButton
                                        compact={true}
                                        label={
                                          gUrls[gIdx]?.trim()
                                            ? 'Replace Photo'
                                            : 'Upload Photo'
                                        }
                                        ariaLabel={`Upload Photo ${gIdx + 2} for color ${dc.colorName}`}
                                        previousUrlToCleanup={gUrls[gIdx]}
                                        onUploaded={(url) =>
                                          updateDraftColorField(
                                            dc.colorName,
                                            (prev) => {
                                              const nextG = [
                                                ...(prev.galleryUrls || [
                                                  '',
                                                  '',
                                                  '',
                                                ]),
                                              ];
                                              while (nextG.length < 3) {
                                                nextG.push('');
                                              }
                                              nextG[gIdx] = url;
                                              return {
                                                ...prev,
                                                galleryUrls: nextG,
                                              };
                                            }
                                          )
                                        }
                                      />
                                      {Boolean(gUrls[gIdx]?.trim()) && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setImagePendingDelete({
                                              label: `New Item (${dc.colorName} · Photo #${gIdx + 2})`,
                                              imageUrl: gUrls[gIdx],
                                              onConfirm: () =>
                                                updateDraftColorField(
                                                  dc.colorName,
                                                  (prev) => {
                                                    const nextG = [
                                                      ...(prev.galleryUrls || [
                                                        '',
                                                        '',
                                                        '',
                                                      ]),
                                                    ];
                                                    while (nextG.length < 3) {
                                                      nextG.push('');
                                                    }
                                                    nextG[gIdx] = '';
                                                    return {
                                                      ...prev,
                                                      galleryUrls: nextG,
                                                    };
                                                  }
                                                ),
                                            })
                                          }
                                          aria-label={`Delete Photo ${gIdx + 2} for color ${dc.colorName}`}
                                          title="Delete this image"
                                          className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                          <span>Delete</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>

                            {/* 5 SIZE TYPE OPTIONS FOR THIS COLOR (Letter / S/M, M/L, L/XL / Number / Months / Years) */}
                            <div className="space-y-2.5">
                              <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-900">
                                Size Type &amp; Sizes for {dc.colorName} (Choose
                                Letter, S/M–L/XL, Number, Months, or Years):
                              </span>
                              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDraftColorField(
                                      dc.colorName,
                                      (prev) => ({
                                        ...prev,
                                        sizeType: 'letter',
                                        sizes: [...LETTER_SIZES],
                                        rawQuantities: {},
                                      })
                                    )
                                  }
                                  className={`py-2 px-2 text-[11px] font-bold uppercase border cursor-pointer ${
                                    dc.sizeType === 'letter'
                                      ? 'bg-zinc-950 text-white border-zinc-950'
                                      : 'bg-white text-zinc-700 border-zinc-300'
                                  }`}
                                >
                                  1. Letter (XS–XL)
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDraftColorField(
                                      dc.colorName,
                                      (prev) => ({
                                        ...prev,
                                        sizeType: 'dual_letter',
                                        sizes:
                                          getPresetsForSizeType('dual_letter'),
                                        rawQuantities: {},
                                      })
                                    )
                                  }
                                  className={`py-2 px-2 text-[11px] font-bold uppercase border cursor-pointer ${
                                    dc.sizeType === 'dual_letter'
                                      ? 'bg-zinc-950 text-white border-zinc-950'
                                      : 'bg-white text-zinc-700 border-zinc-300'
                                  }`}
                                >
                                  2. S/M, M/L, L/XL
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDraftColorField(
                                      dc.colorName,
                                      (prev) => ({
                                        ...prev,
                                        sizeType: 'numeric',
                                        sizes: [...NUMERIC_SIZES],
                                        rawQuantities: {},
                                      })
                                    )
                                  }
                                  className={`py-2 px-2 text-[11px] font-bold uppercase border cursor-pointer ${
                                    dc.sizeType === 'numeric'
                                      ? 'bg-zinc-950 text-white border-zinc-950'
                                      : 'bg-white text-zinc-700 border-zinc-300'
                                  }`}
                                >
                                  3. Number (36, 38...)
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDraftColorField(
                                      dc.colorName,
                                      (prev) => ({
                                        ...prev,
                                        sizeType: 'months',
                                        sizes: getPresetsForSizeType('months'),
                                        rawQuantities: {},
                                      })
                                    )
                                  }
                                  className={`py-2 px-2 text-[11px] font-bold uppercase border cursor-pointer ${
                                    dc.sizeType === 'months'
                                      ? 'bg-zinc-950 text-white border-zinc-950'
                                      : 'bg-white text-zinc-700 border-zinc-300'
                                  }`}
                                >
                                  4. Months (Baby)
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDraftColorField(
                                      dc.colorName,
                                      (prev) => ({
                                        ...prev,
                                        sizeType: 'years',
                                        sizes: getPresetsForSizeType('years'),
                                        rawQuantities: {},
                                      })
                                    )
                                  }
                                  className={`py-2 px-2 text-[11px] font-bold uppercase border cursor-pointer ${
                                    dc.sizeType === 'years'
                                      ? 'bg-zinc-950 text-white border-zinc-950'
                                      : 'bg-white text-zinc-700 border-zinc-300'
                                  }`}
                                >
                                  5. Years (Kids)
                                </button>
                              </div>

                              {/* Preset Size Toggles */}
                              <div className="flex flex-wrap gap-1.5">
                                {presetList.map((presetSz) => {
                                  const active = dc.sizes.includes(presetSz);
                                  return (
                                    <button
                                      key={presetSz}
                                      type="button"
                                      onClick={() =>
                                        updateDraftColorField(
                                          dc.colorName,
                                          (prev) => {
                                            const nextSizes = active
                                              ? prev.sizes.filter(
                                                  (s) => s !== presetSz
                                                )
                                              : [...prev.sizes, presetSz];
                                            return {
                                              ...prev,
                                              sizes: nextSizes,
                                            };
                                          }
                                        )
                                      }
                                      className={`px-2.5 py-1 text-[11px] font-mono-tabular font-semibold border flex items-center gap-1 cursor-pointer ${
                                        active
                                          ? 'bg-zinc-950 text-white border-zinc-950'
                                          : 'bg-white text-zinc-700 border-zinc-300'
                                      }`}
                                    >
                                      {active && <Check className="w-3 h-3" />}
                                      <span>{presetSz}</span>
                                    </button>
                                  );
                                })}
                              </div>

                              {/* Custom Size Input (e.g. 0-3 Months, 10-11 Years, 36, XXL) */}
                              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                <input
                                  type="text"
                                  value={dc.customSizeInput || ''}
                                  onChange={(e) =>
                                    updateDraftColorField(
                                      dc.colorName,
                                      (prev) => ({
                                        ...prev,
                                        customSizeInput: e.target.value,
                                      })
                                    )
                                  }
                                  placeholder={
                                    dc.sizeType === 'months'
                                      ? 'Add new Months size (e.g. 0-3 Months, 24-36 Months)'
                                      : dc.sizeType === 'years'
                                      ? 'Add new Years size (e.g. 10-11 Years, 12-13 Years)'
                                      : dc.sizeType === 'numeric'
                                      ? 'Add custom numeric size (e.g. 36, 46)'
                                      : dc.sizeType === 'dual_letter'
                                      ? 'Add custom size (e.g. XS/S, XL/XXL)'
                                      : 'Add custom size (e.g. XXL, One Size)'
                                  }
                                  className="w-full sm:flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const raw = (
                                      dc.customSizeInput || ''
                                    ).trim();
                                    if (!raw) return;
                                    const normalized = normalizeSizeEntry(
                                      raw,
                                      dc.sizeType
                                    );
                                    if (!normalized) return;
                                    registerCustomSizePreset(
                                      dc.sizeType,
                                      normalized
                                    );
                                    updateDraftColorField(
                                      dc.colorName,
                                      (prev) => {
                                        const nextSizes = prev.sizes.includes(
                                          normalized
                                        )
                                          ? prev.sizes
                                          : [...prev.sizes, normalized];
                                        return {
                                          ...prev,
                                          sizes: nextSizes,
                                          rawQuantities: {
                                            ...(prev.rawQuantities || {}),
                                            [normalized]:
                                              prev.rawQuantities?.[normalized] ??
                                              '5',
                                          },
                                          customSizeInput: '',
                                        };
                                      }
                                    );
                                  }}
                                  className="px-3 py-1.5 bg-zinc-900 text-white text-xs font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  + Add Size
                                </button>
                              </div>

                              {/* Per-Size Quantity Inputs for this Color */}
                              {dc.sizes.length > 0 && (
                                <div className="pt-2 border-t border-zinc-200 space-y-1.5">
                                  <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-700">
                                    Stock Quantity per Size for {dc.colorName}:
                                  </span>
                                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                    {dc.sizes.map((sz) => (
                                      <div
                                        key={sz}
                                        className="flex items-center justify-between gap-1.5 p-1.5 bg-zinc-50 border border-zinc-300"
                                      >
                                        <span className="text-xs font-mono-tabular font-bold text-zinc-900 truncate">
                                          {sz}
                                        </span>
                                        <input
                                          type="number"
                                          min="0"
                                          value={dc.rawQuantities?.[sz] ?? '5'}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            updateDraftColorField(
                                              dc.colorName,
                                              (prev) => ({
                                                ...prev,
                                                rawQuantities: {
                                                  ...(prev.rawQuantities || {}),
                                                  [sz]: val,
                                                },
                                              })
                                            );
                                          }}
                                          className="w-16 px-1.5 py-1 text-xs font-mono-tabular text-right bg-white border border-zinc-300"
                                        />
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* SINGLE PRODUCT SIZES & QUANTITIES (Hidden when Full Set is selected) */}
              {!itemHasColors && !isFullSetCategorySelected && (
                <div className="p-4 bg-zinc-50 border border-zinc-200 space-y-3">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-950">
                    Sizes &amp; Per-Size Quantity Configuration (Defaults to 5
                    per size) *
                  </label>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <button
                      type="button"
                      onClick={() => handleSizeTypeChange('letter')}
                      className={`py-2 px-2 text-[11px] font-bold uppercase border cursor-pointer ${
                        itemSizeType === 'letter'
                          ? 'bg-zinc-950 text-white border-zinc-950'
                          : 'bg-white text-zinc-700 border-zinc-300'
                      }`}
                    >
                      1. Letter (XS–XL)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSizeTypeChange('dual_letter')}
                      className={`py-2 px-2 text-[11px] font-bold uppercase border cursor-pointer ${
                        itemSizeType === 'dual_letter'
                          ? 'bg-zinc-950 text-white border-zinc-950'
                          : 'bg-white text-zinc-700 border-zinc-300'
                      }`}
                    >
                      2. S/M, M/L, L/XL
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSizeTypeChange('numeric')}
                      className={`py-2 px-2 text-[11px] font-bold uppercase border cursor-pointer ${
                        itemSizeType === 'numeric'
                          ? 'bg-zinc-950 text-white border-zinc-950'
                          : 'bg-white text-zinc-700 border-zinc-300'
                      }`}
                    >
                      3. Number (36, 38...)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSizeTypeChange('months')}
                      className={`py-2 px-2 text-[11px] font-bold uppercase border cursor-pointer ${
                        itemSizeType === 'months'
                          ? 'bg-zinc-950 text-white border-zinc-950'
                          : 'bg-white text-zinc-700 border-zinc-300'
                      }`}
                    >
                      4. Months (Baby)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSizeTypeChange('years')}
                      className={`py-2 px-2 text-[11px] font-bold uppercase border cursor-pointer ${
                        itemSizeType === 'years'
                          ? 'bg-zinc-950 text-white border-zinc-950'
                          : 'bg-white text-zinc-700 border-zinc-300'
                      }`}
                    >
                      5. Years (Kids)
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {getPresetsForSizeType(itemSizeType).map((presetSize) => {
                      const active = selectedSizes.includes(presetSize);
                      return (
                        <button
                          key={presetSize}
                          type="button"
                          onClick={() => toggleSize(presetSize)}
                          className={`px-2.5 py-1 text-xs font-mono-tabular font-semibold border flex items-center gap-1 cursor-pointer ${
                            active
                              ? 'bg-zinc-950 text-white border-zinc-950'
                              : 'bg-white text-zinc-700 border-zinc-300'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                          <span>{presetSize}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Add Custom Size Input for Single-Color Product (Months, Years, Numeric, S/M–L/XL, Letter) */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={customSizeInput}
                      onChange={(e) => setCustomSizeInput(e.target.value)}
                      placeholder={
                        itemSizeType === 'months'
                          ? 'Add new Months size (e.g. 0-3 Months, 24-36 Months)'
                          : itemSizeType === 'years'
                          ? 'Add new Years size (e.g. 10-11 Years, 12-13 Years)'
                          : itemSizeType === 'numeric'
                          ? 'Add custom numeric size (e.g. 36, 46)'
                          : itemSizeType === 'dual_letter'
                          ? 'Add custom size (e.g. XS/S, XL/XXL)'
                          : 'Add custom size (e.g. XXL, One Size)'
                      }
                      aria-label="Add custom size for product"
                      className="w-full sm:flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomSize}
                      className="px-3 py-1.5 bg-zinc-900 text-white text-xs font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
                    >
                      + Add Size
                    </button>
                  </div>

                  {selectedSizes.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2">
                      {selectedSizes.map((sz) => (
                        <div
                          key={sz}
                          className="flex items-center justify-between gap-2 bg-white border border-zinc-300 px-2.5 py-1.5"
                        >
                          <span className="text-xs font-mono-tabular font-bold text-zinc-950">
                            {sz}
                          </span>
                          <input
                            type="number"
                            min="0"
                            value={perSizeRawQuantities[sz] ?? ''}
                            onChange={(e) =>
                              setPerSizeRawQuantities((prev) => ({
                                ...prev,
                                [sz]: e.target.value,
                              }))
                            }
                            placeholder="Default: 5"
                            aria-label={`Quantity for size ${sz}`}
                            className="w-20 px-2 py-1 text-xs font-mono-tabular border border-zinc-200 text-right"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* MATERIALS CHECKMARK SELECTOR (OPTIONAL VIA CHECKBOX — Hidden when Full Set is selected) */}
              {!isFullSetCategorySelected && (
                <div className="p-4 bg-zinc-50 border border-zinc-300 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={itemHasMaterials}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setItemHasMaterials(checked);
                          if (checked && selectedMaterials.length === 0) {
                            setSelectedMaterials(
                              allMaterials[0] ? [allMaterials[0]] : []
                            );
                          }
                        }}
                        className="w-4 h-4 accent-zinc-950 cursor-pointer"
                      />
                      <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-950">
                        Add Material to Product (Show Material Type on Website)
                      </span>
                    </label>
                    {itemHasMaterials && (
                      <div className="flex items-center gap-2">
                        {allMaterials.length > 6 && (
                          <span className="text-[10px] font-medium text-zinc-400">
                            Scroll to see all
                          </span>
                        )}
                        <span className="text-[11px] text-zinc-500">
                          {selectedMaterials.length} Checkmarked
                        </span>
                      </div>
                    )}
                  </div>

                  {itemHasMaterials && (
                    <div className="space-y-3 pt-2 border-t border-zinc-200">
                      <div className="max-h-[140px] sm:max-h-[156px] overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] p-2 bg-white border border-zinc-200 rounded-lg">
                        {allMaterials.length === 0 ? (
                          <p className="text-[11px] text-zinc-400 py-1">
                            No saved materials yet. Add a custom material below.
                          </p>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {allMaterials.map((mat) => {
                              const matLower = mat.trim().toLowerCase();
                              const checked = selectedMaterials.some(
                                (m) => m.trim().toLowerCase() === matLower
                              );
                              return (
                                <div
                                  key={mat}
                                  className={`flex items-stretch border transition-colors ${
                                    checked
                                      ? 'bg-zinc-950 text-white border-zinc-950 font-bold'
                                      : 'bg-white text-zinc-800 border-zinc-300'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => toggleMaterial(mat)}
                                    aria-pressed={checked}
                                    className="flex-1 min-w-0 px-2.5 py-2 text-xs font-medium text-left flex items-center justify-between gap-1.5 cursor-pointer"
                                  >
                                    <span className="truncate">{mat}</span>
                                    {checked && (
                                      <Check className="w-3 h-3 shrink-0" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setMaterialPendingDelete(mat);
                                    }}
                                    aria-label={`Delete material ${mat}`}
                                    title={`Delete ${mat}`}
                                    className={`px-2 flex items-center justify-center border-l transition-colors cursor-pointer shrink-0 hover:bg-red-600 hover:text-white ${
                                      checked
                                        ? 'border-zinc-700 text-zinc-300'
                                        : 'border-zinc-200 text-zinc-400'
                                    }`}
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={newMaterialInput}
                          onChange={(e) => setNewMaterialInput(e.target.value)}
                          placeholder="Add custom material (e.g. Calfskin)..."
                          className="w-full sm:flex-1 min-w-0 px-3 py-1.5 text-xs bg-white border border-zinc-300"
                        />
                        <button
                          type="button"
                          onClick={handleAddAndCheckCustomMaterial}
                          className="px-3 py-1.5 bg-zinc-900 text-white text-xs font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap shrink-0"
                        >
                          + Add &amp; Check
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Editorial Notes */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-900">
                      Product Notes / Description
                    </label>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={itemDescription}
                  onChange={(e) => {
                    setItemDescription(e.target.value);
                  }}
                  placeholder="Optional silhouette and construction notes..."
                  className="w-full px-3 py-2 text-xs border border-zinc-300"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2 border-t border-zinc-200">
                <button
                  type="button"
                  onClick={() => setIsAddProductModalOpen(false)}
                  className="px-4 py-3 rounded-xl bg-zinc-100 text-zinc-800 text-xs font-bold uppercase tracking-wider cursor-pointer text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-3 rounded-xl bg-zinc-950 text-white text-xs font-bold tracking-[0.12em] uppercase hover:bg-zinc-800 transition-colors cursor-pointer text-center"
                >
                  Publish Item to SAMO Storefront
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
