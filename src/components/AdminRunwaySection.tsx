import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Film,
  GripVertical,
  Info,
  Link2,
  Loader2,
  Monitor,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Smartphone,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  RunwayLook,
  RunwayMotionStyle,
  RunwaySectionConfig,
  SamoProductItem,
} from '../types/runway';
import {
  formatRunwayFileSize,
  RunwayShrinkResult,
  shrinkRunwayCutoutAlphaSafe,
} from '../utils/runwayImageShrink';
import { getEffectiveProductPrice } from '../utils/catalogLogic';

export interface AdminRunwaySectionProps {
  config: RunwaySectionConfig;
  products: SamoProductItem[];
  /** Called ONLY when the admin explicitly clicks "Save Changes" (supports async D1 save). */
  onSave?: (nextConfig: RunwaySectionConfig) => Promise<void> | void;
  /** Backwards-compatible alias for onSave. */
  onChange?: (nextConfig: RunwaySectionConfig) => Promise<void> | void;
  /** Optional reset handler. If it returns a RunwaySectionConfig, it loads into draft until Save is clicked. */
  onResetDefaults?: () => RunwaySectionConfig | void;
  /** Optional production R2 upload callback for shrunk transparent cutouts. */
  onUploadCutoutFile?: (shrunk: RunwayShrinkResult) => Promise<string>;
  /** Optional production R2 upload callback for turnaround videos (.mp4/.webm). */
  onUploadTurnaroundVideoFile?: (file: File) => Promise<{ url: string; sizeKB?: number }>;
  /** Optional production R2 cleanup callback fired ONLY after Save Changes succeeds (or Discard abandons new uploads). */
  onDeleteMediaUrls?: (urls: string[]) => Promise<void> | void;
  /** Optional cutout quick-select presets (pass only in local sandbox or R2 preset list; omitted on live store). */
  cutoutPresets?: Array<{ label: string; url: string }>;
}

const STYLE_OPTIONS: Array<{
  id: RunwayMotionStyle;
  label: string;
  desc: string;
}> = [
  {
    id: 'ring',
    label: '3D Ring',
    desc: 'Centered hero model with neighboring looks orbiting behind.',
  },
  {
    id: 'catwalk',
    label: 'Catwalk Cinema',
    desc: 'Diagonal lineup receding left with smooth forward morph.',
  },
  {
    id: 'queue',
    label: 'Classic Queue',
    desc: 'Front-left hero with looks stepping back diagonally right.',
  },
];

function isManagedRemoteMediaUrl(url: string | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed);
}

function collectAllMediaUrls(cfg: RunwaySectionConfig): Set<string> {
  const urls = new Set<string>();
  for (const look of cfg.looks) {
    if (isManagedRemoteMediaUrl(look.modelImageUrl)) urls.add(look.modelImageUrl.trim());
    if (isManagedRemoteMediaUrl(look.turnaroundVideoUrl)) {
      urls.add(look.turnaroundVideoUrl.trim());
    }
  }
  return urls;
}

interface CutoutUploadSummary {
  hasTransparency: boolean;
  originalBytes: number;
  compressedBytes: number;
  reductionPercent: number;
  width: number;
  height: number;
  formatLabel: string;
  usedSafariPngFallback: boolean;
  wasShrunk: boolean;
}

interface VideoUploadSummary {
  sizeBytes: number;
  isLarge: boolean;
}

interface AdminMotionPreviewProps {
  videoUrl: string;
  cutoutUrl: string;
  title: string;
  onClose: () => void;
}

const AdminMotionPreview: React.FC<AdminMotionPreviewProps> = ({
  videoUrl,
  cutoutUrl,
  title,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [phase, setPhase] = useState<'idle' | 'entering' | 'paused' | 'exiting'>('idle');
  const [durationSec, setDurationSec] = useState<number | null>(null);
  const [showVideo, setShowVideo] = useState<boolean>(false);

  useEffect(() => {
    setPhase('idle');
    setShowVideo(false);
    setDurationSec(null);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [videoUrl]);

  useEffect(() => {
    if (phase !== 'entering' && phase !== 'exiting') return;
    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      const vid = videoRef.current;
      if (vid && Number.isFinite(vid.duration) && vid.duration > 0.25) {
        const mid = vid.duration * 0.5;
        if (phase === 'entering') {
          if (vid.readyState >= 2 && vid.currentTime > 0.01) setShowVideo(true);
          if (vid.currentTime >= mid - 0.02 || vid.ended) {
            try {
              vid.pause();
              vid.currentTime = mid;
            } catch {}
            setShowVideo(true);
            setPhase('paused');
            return;
          }
        } else if (phase === 'exiting') {
          if (vid.ended || vid.currentTime >= vid.duration - 0.05) {
            try {
              vid.pause();
              vid.currentTime = 0;
            } catch {}
            setShowVideo(false);
            setPhase('idle');
            return;
          }
        }
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [phase]);

  const handleStepForward = () => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.defaultMuted = true;
    vid.muted = true;
    vid.playsInline = true;
    try {
      vid.currentTime = 0;
    } catch {}
    setPhase('entering');
    vid.play().catch(() => {
      setShowVideo(false);
      setPhase('idle');
    });
  };

  const handleStepBack = () => {
    const vid = videoRef.current;
    if (!vid || !Number.isFinite(vid.duration) || vid.duration <= 0.25) {
      setShowVideo(false);
      setPhase('idle');
      return;
    }
    const mid = vid.duration * 0.5;
    try {
      if (vid.currentTime < mid - 0.04) vid.currentTime = mid;
    } catch {}
    setPhase('exiting');
    vid.play().catch(() => {
      setShowVideo(false);
      setPhase('idle');
    });
  };

  const halfSec = durationSec ? (durationSec * 0.5).toFixed(1) : null;
  const isTooShort = durationSec !== null && durationSec < 1.5;

  return (
    <div
      data-testid="admin-motion-preview-stage"
      className="p-3 rounded-[10px] border border-zinc-700 bg-zinc-900/80 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-white font-semibold">
          2-Phase Focus Motion Tester
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close motion preview"
          className="w-6 h-6 rounded-md border border-zinc-700 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Pure Studio White Stage (never dark-inverted so mix-blend-multiply previews accurately!) */}
      <div className="relative mx-auto w-full max-w-[180px] aspect-[560/810] rounded-[9px] bg-[#FAFAFA] border border-zinc-300 overflow-hidden flex items-end justify-center">
        <div
          className="relative h-full w-full flex items-end justify-center"
          style={{ mixBlendMode: phase === 'idle' ? 'normal' : 'multiply' }}
        >
          <video
            ref={videoRef}
            src={videoUrl}
            muted
            playsInline
            preload="auto"
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setDurationSec(d);
            }}
            style={{ opacity: showVideo ? 1 : 0 }}
            className="absolute inset-0 z-10 h-full w-full object-contain object-bottom pointer-events-none"
          />
          {cutoutUrl && (
            <img
              src={cutoutUrl}
              alt={title}
              style={{ opacity: showVideo ? 0 : 1 }}
              className="relative z-20 h-full w-full object-contain object-bottom pointer-events-none"
            />
          )}
        </div>

        <span
          data-testid="admin-motion-preview-phase"
          className="absolute bottom-2 left-1/2 -translate-x-1/2 z-30 px-2 py-0.5 rounded-full bg-[#09090b]/90 text-[#ffffff] font-mono-tabular text-[8.5px] uppercase tracking-[0.1em] whitespace-nowrap"
        >
          {phase === 'idle'
            ? 'Frame 1 (Lineup)'
            : phase === 'entering'
              ? 'Stepping Forward...'
              : phase === 'paused'
                ? '50% Showcase (Pins Show)'
                : 'Returning...'}
        </span>
      </div>

      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          data-testid="admin-motion-step-forward"
          disabled={phase === 'entering' || phase === 'exiting'}
          onClick={handleStepForward}
          className="flex-1 h-8 px-2.5 rounded-[7px] bg-white text-zinc-950 disabled:opacity-45 font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.1em] inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Play className="w-3 h-3" />
          <span>1. Step Forward</span>
        </button>
        <button
          type="button"
          data-testid="admin-motion-step-back"
          disabled={phase !== 'paused'}
          onClick={handleStepBack}
          className="flex-1 h-8 px-2.5 rounded-[7px] border border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-zinc-500 disabled:opacity-40 font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.1em] inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>2. Step Back</span>
        </button>
      </div>

      {durationSec !== null && (
        <div
          className={`text-center font-mono-tabular text-[10px] ${
            isTooShort ? 'text-amber-400' : 'text-zinc-400'
          }`}
        >
          {durationSec.toFixed(1)}s total ({halfSec}s in / {halfSec}s return)
          {isTooShort ? ' — short clip; 3.5s–5s round-trip looks smoothest' : ''}
        </div>
      )}
    </div>
  );
};

export const AdminRunwaySection: React.FC<AdminRunwaySectionProps> = ({
  config,
  products,
  onSave,
  onChange,
  onResetDefaults,
  onUploadCutoutFile,
  onUploadTurnaroundVideoFile,
  onDeleteMediaUrls,
  cutoutPresets = [],
}) => {
  // Explicit draft state — nothing touches live Storefront / D1 until "Save Changes" is clicked!
  const [draftConfig, setDraftConfig] = useState<RunwaySectionConfig>(config);
  const lastPropJsonRef = useRef<string>(JSON.stringify(config));

  const [selectedLookId, setSelectedLookId] = useState<string>(config.looks[0]?.id || '');
  const [selectedPinId, setSelectedPinId] = useState<string | null>(
    config.looks[0]?.pins[0]?.id || null
  );
  const [draggingPinId, setDraggingPinId] = useState<string | null>(null);
  const [pickerMode, setPickerMode] = useState<'closed' | 'add' | 'replace'>('closed');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [productQuery, setProductQuery] = useState<string>('');

  const [isShrinkingCutout, setIsShrinkingCutout] = useState<boolean>(false);
  const [cutoutSummary, setCutoutSummary] = useState<CutoutUploadSummary | null>(null);
  const [cutoutError, setCutoutError] = useState<string | null>(null);

  const [isUploadingVideo, setIsUploadingVideo] = useState<boolean>(false);
  const [videoSummary, setVideoSummary] = useState<VideoUploadSummary | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [motionPreviewOpen, setMotionPreviewOpen] = useState<boolean>(false);

  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<boolean>(false);
  const [copiedLookId, setCopiedLookId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const savedToastTimerRef = useRef<number | null>(null);

  // Safe R2 orphan cleanup queues (only flushed on Save, Discard, or abandoned Unmount!)
  const pendingDeletedMediaRef = useRef<Set<string>>(new Set());
  const newlyUploadedMediaRef = useRef<Set<string>>(new Set());
  const draftBlobUrlsRef = useRef<Set<string>>(new Set());
  const latestSavedConfigRef = useRef<RunwaySectionConfig>(config);
  const onDeleteMediaUrlsRef = useRef(onDeleteMediaUrls);

  latestSavedConfigRef.current = config;
  onDeleteMediaUrlsRef.current = onDeleteMediaUrls;

  const savedConfigJson = useMemo(() => JSON.stringify(config), [config]);
  const draftConfigJson = useMemo(() => JSON.stringify(draftConfig), [draftConfig]);
  const isDirty = draftConfigJson !== savedConfigJson;

  // Sync draft when parent config updates externally (e.g. initial load or after commit)
  useEffect(() => {
    if (savedConfigJson !== lastPropJsonRef.current) {
      lastPropJsonRef.current = savedConfigJson;
      setDraftConfig(config);
    }
  }, [config, savedConfigJson]);

  useEffect(() => {
    return () => {
      if (savedToastTimerRef.current !== null) {
        window.clearTimeout(savedToastTimerRef.current);
      }
      // Clean up any abandoned brand-new remote R2 uploads if admin leaves without clicking Save
      const deleteFn = onDeleteMediaUrlsRef.current;
      if (deleteFn && newlyUploadedMediaRef.current.size > 0) {
        const savedRemoteUrls = collectAllMediaUrls(latestSavedConfigRef.current);
        const abandoned = Array.from(newlyUploadedMediaRef.current).filter(
          (u) => !savedRemoteUrls.has(u)
        );
        if (abandoned.length > 0) {
          Promise.resolve(deleteFn(abandoned)).catch(() => {});
        }
      }
      // Only revoke unsaved local sandbox blob: preview URLs (keep any blob: URLs committed to saved config!)
      const savedAllUrls = new Set(
        latestSavedConfigRef.current.looks.flatMap((l) => [
          l.modelImageUrl,
          l.turnaroundVideoUrl || '',
        ])
      );
      draftBlobUrlsRef.current.forEach((blobUrl) => {
        if (!savedAllUrls.has(blobUrl)) {
          try {
            URL.revokeObjectURL(blobUrl);
          } catch {
            // Ignore
          }
        }
      });
      draftBlobUrlsRef.current.clear();
    };
  }, []);

  const womenProducts = useMemo(
    () =>
      products
        .filter((p) => p.department === 'women' && !p.hiddenFromStore)
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name)),
    [products]
  );

  const categories = useMemo(
    () => Array.from(new Set(womenProducts.map((p) => p.category))).sort(),
    [womenProducts]
  );

  const productById = useMemo(() => {
    const map = new Map<string, SamoProductItem>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const activeLook =
    draftConfig.looks.find((l) => l.id === selectedLookId) || draftConfig.looks[0] || null;

  const filteredCatalog = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return womenProducts.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q) &&
        !(p.garmentCode || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [womenProducts, categoryFilter, productQuery]);

  const queueMediaForDeferredDelete = (url?: string) => {
    if (isManagedRemoteMediaUrl(url)) {
      pendingDeletedMediaRef.current.add(url.trim());
    }
  };

  const updateDraft = (updater: (prev: RunwaySectionConfig) => RunwaySectionConfig) => {
    setSaveError(null);
    setDraftConfig(updater);
  };

  const updateLook = (lookId: string, updater: (look: RunwayLook) => RunwayLook) => {
    updateDraft((prev) => ({
      ...prev,
      looks: prev.looks.map((l) => (l.id === lookId ? updater(l) : l)),
    }));
  };

  const handleSaveChanges = async () => {
    if (!isDirty || isSaving) return;
    const commitFn = onSave || onChange;
    if (!commitFn) return;

    setIsSaving(true);
    setSaveError(null);
    try {
      const previousSavedRemoteUrls = collectAllMediaUrls(config);
      await commitFn(draftConfig);
      lastPropJsonRef.current = JSON.stringify(draftConfig);
      latestSavedConfigRef.current = draftConfig;

      // Delete EVERY replaced/removed remote R2 video or cutout AFTER save succeeds
      if (onDeleteMediaUrls) {
        const activeRemoteUrls = collectAllMediaUrls(draftConfig);
        const candidates = new Set<string>([
          ...Array.from(pendingDeletedMediaRef.current),
          ...Array.from(previousSavedRemoteUrls),
        ]);
        const orphaned = Array.from(candidates).filter((u) => !activeRemoteUrls.has(u));
        if (orphaned.length > 0) {
          Promise.resolve(onDeleteMediaUrls(orphaned)).catch((err) => {
            console.warn('Deferred R2 cleanup warning:', err);
          });
        }
      }
      pendingDeletedMediaRef.current.clear();
      newlyUploadedMediaRef.current.clear();

      // Revoke only replaced/unused local sandbox blob: URLs while keeping newly saved ones alive!
      const activeLocalUrls = new Set(
        draftConfig.looks.flatMap((l) => [l.modelImageUrl, l.turnaroundVideoUrl || ''])
      );
      draftBlobUrlsRef.current.forEach((blobUrl) => {
        if (!activeLocalUrls.has(blobUrl)) {
          try {
            URL.revokeObjectURL(blobUrl);
          } catch {
            // Ignore
          }
          draftBlobUrlsRef.current.delete(blobUrl);
        }
      });

      if (savedToastTimerRef.current !== null) {
        window.clearTimeout(savedToastTimerRef.current);
      }
      setSavedToast(true);
      savedToastTimerRef.current = window.setTimeout(() => {
        setSavedToast(false);
        savedToastTimerRef.current = null;
      }, 2400);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save Runway changes.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDiscardChanges = () => {
    if (isSaving) return;
    if (onDeleteMediaUrls && newlyUploadedMediaRef.current.size > 0) {
      const liveRemoteUrls = collectAllMediaUrls(config);
      const abandoned = Array.from(newlyUploadedMediaRef.current).filter(
        (u) => !liveRemoteUrls.has(u)
      );
      if (abandoned.length > 0) {
        Promise.resolve(onDeleteMediaUrls(abandoned)).catch(() => {});
      }
    }
    newlyUploadedMediaRef.current.clear();
    pendingDeletedMediaRef.current.clear();

    const liveUrls = new Set(
      config.looks.flatMap((l) => [l.modelImageUrl, l.turnaroundVideoUrl || ''])
    );
    draftBlobUrlsRef.current.forEach((blobUrl) => {
      if (!liveUrls.has(blobUrl)) {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // Ignore
        }
        draftBlobUrlsRef.current.delete(blobUrl);
      }
    });

    setDraftConfig(config);
    setSaveError(null);
    setCutoutSummary(null);
    setCutoutError(null);
    setVideoSummary(null);
    setVideoError(null);
    setMotionPreviewOpen(false);
    setPickerMode('closed');
    if (!config.looks.some((l) => l.id === selectedLookId)) {
      setSelectedLookId(config.looks[0]?.id || '');
      setSelectedPinId(config.looks[0]?.pins[0]?.id || null);
    }
  };

  const handleReset = () => {
    if (!onResetDefaults) return;
    const maybeDefaults = onResetDefaults();
    if (maybeDefaults) {
      setDraftConfig(maybeDefaults);
      setSelectedLookId(maybeDefaults.looks[0]?.id || '');
      setSelectedPinId(maybeDefaults.looks[0]?.pins[0]?.id || null);
      setCutoutSummary(null);
      setVideoSummary(null);
      setMotionPreviewOpen(false);
      setPickerMode('closed');
    }
  };

  const moveLook = (lookId: string, dir: -1 | 1) => {
    updateDraft((prev) => {
      const idx = prev.looks.findIndex((l) => l.id === lookId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.looks.length) return prev;
      const copy = prev.looks.slice();
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return { ...prev, looks: copy };
    });
  };

  const addNewLook = () => {
    const nextNum = draftConfig.looks.length + 1;
    const fallbackCutout = cutoutPresets[0]?.url || draftConfig.looks[0]?.modelImageUrl || '';
    const newLook: RunwayLook = {
      id: `look-${Date.now()}`,
      title: `Look ${String(nextNum).padStart(2, '0')}`,
      modelImageUrl: fallbackCutout,
      pins: [],
    };
    updateDraft((prev) => ({ ...prev, looks: [...prev.looks, newLook] }));
    setSelectedLookId(newLook.id);
    setSelectedPinId(null);
    setCutoutSummary(null);
    setCutoutError(null);
    setVideoSummary(null);
    setVideoError(null);
    setMotionPreviewOpen(false);
    setPickerMode('add');
  };

  const deleteLook = (lookId: string) => {
    if (draftConfig.looks.length <= 1) return;
    const targetLook = draftConfig.looks.find((l) => l.id === lookId);
    if (targetLook) {
      queueMediaForDeferredDelete(targetLook.modelImageUrl);
      queueMediaForDeferredDelete(targetLook.turnaroundVideoUrl);
    }
    const nextLooks = draftConfig.looks.filter((l) => l.id !== lookId);
    updateDraft((prev) => ({ ...prev, looks: nextLooks }));
    setSelectedLookId(nextLooks[0]?.id || '');
    setSelectedPinId(nextLooks[0]?.pins[0]?.id || null);
    setMotionPreviewOpen(false);
    setPickerMode('closed');
  };

  const computePercentFromClient = (clientX: number, clientY: number) => {
    const el = canvasRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.round(Math.max(8, Math.min(92, ((clientX - rect.left) / rect.width) * 100)));
    const y = Math.round(Math.max(6, Math.min(94, ((clientY - rect.top) / rect.height) * 100)));
    return { x, y };
  };

  // True drag-and-drop pin placement on mouse & touch
  const handlePinPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    pinId: string
  ) => {
    e.stopPropagation();
    setSelectedPinId(pinId);
    setDraggingPinId(pinId);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if capture unavailable
    }
  };

  const handlePinPointerMove = (
    e: React.PointerEvent<HTMLButtonElement>,
    pinId: string
  ) => {
    if (draggingPinId !== pinId || !activeLook) return;
    const pos = computePercentFromClient(e.clientX, e.clientY);
    if (!pos) return;
    updateLook(activeLook.id, (look) => ({
      ...look,
      pins: look.pins.map((p) => (p.id === pinId ? { ...p, x: pos.x, y: pos.y } : p)),
    }));
  };

  const handlePinPointerUp = (
    e: React.PointerEvent<HTMLButtonElement>,
    pinId: string
  ) => {
    if (draggingPinId !== pinId) return;
    setDraggingPinId(null);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  // Tap-to-snap fallback on the canvas when a pin is already selected
  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!activeLook || !selectedPinId) return;
    if (!activeLook.pins.some((p) => p.id === selectedPinId)) return;
    const pos = computePercentFromClient(e.clientX, e.clientY);
    if (!pos) return;
    updateLook(activeLook.id, (look) => ({
      ...look,
      pins: look.pins.map((p) => (p.id === selectedPinId ? { ...p, x: pos.x, y: pos.y } : p)),
    }));
  };

  const handleUploadModelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeLook) return;

    setIsShrinkingCutout(true);
    setCutoutError(null);
    try {
      const shrunk = await shrinkRunwayCutoutAlphaSafe(file, {
        maxWidth: 560,
        maxHeight: 810,
        targetReductionRatio: 0.68,
        minQuality: 0.72,
      });

      const previousUrl = activeLook.modelImageUrl;
      let nextUrl = shrunk.dataUrl;
      if (onUploadCutoutFile) {
        nextUrl = await onUploadCutoutFile(shrunk);
        if (isManagedRemoteMediaUrl(nextUrl)) {
          newlyUploadedMediaRef.current.add(nextUrl.trim());
        }
      }
      queueMediaForDeferredDelete(previousUrl);

      setCutoutSummary({
        hasTransparency: shrunk.hasTransparency,
        originalBytes: shrunk.originalBytes,
        compressedBytes: shrunk.compressedBytes,
        reductionPercent: shrunk.reductionPercent,
        width: shrunk.width,
        height: shrunk.height,
        formatLabel: shrunk.contentType === 'image/webp' ? 'Transparent WebP' : 'Transparent PNG',
        usedSafariPngFallback: shrunk.usedSafariPngFallback,
        wasShrunk: shrunk.wasShrunk,
      });
      updateLook(activeLook.id, (look) => ({ ...look, modelImageUrl: nextUrl }));
    } catch (err) {
      setCutoutError(err instanceof Error ? err.message : 'Failed to process cutout photo.');
    } finally {
      setIsShrinkingCutout(false);
    }
  };

  const handleUploadTurnaroundVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeLook) return;

    const isVideo =
      (file.type && file.type.startsWith('video/')) ||
      /\.(mp4|webm|mov|m4v|hevc)$/i.test(file.name || '');
    if (!isVideo) {
      setVideoError('Please upload a valid .mp4 or .webm turnaround video.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setVideoError('Video is over 15 MB. Please compress to a short 4s .mp4 (~350 KB – 2 MB).');
      return;
    }

    setIsUploadingVideo(true);
    setVideoError(null);
    try {
      const previousUrl = activeLook.turnaroundVideoUrl;
      let nextUrl = '';
      if (onUploadTurnaroundVideoFile) {
        const res = await onUploadTurnaroundVideoFile(file);
        nextUrl = res.url;
        if (isManagedRemoteMediaUrl(nextUrl)) {
          newlyUploadedMediaRef.current.add(nextUrl.trim());
        }
      } else {
        nextUrl = URL.createObjectURL(file);
        draftBlobUrlsRef.current.add(nextUrl);
      }

      queueMediaForDeferredDelete(previousUrl);
      setVideoSummary({
        sizeBytes: file.size,
        isLarge: file.size > 2 * 1024 * 1024,
      });
      updateLook(activeLook.id, (look) => ({ ...look, turnaroundVideoUrl: nextUrl }));
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Failed to upload focus video.');
    } finally {
      setIsUploadingVideo(false);
    }
  };

  const handleRemoveTurnaroundVideo = () => {
    if (!activeLook) return;
    queueMediaForDeferredDelete(activeLook.turnaroundVideoUrl);
    setVideoSummary(null);
    setVideoError(null);
    setMotionPreviewOpen(false);
    updateLook(activeLook.id, (look) => {
      const next = { ...look };
      delete next.turnaroundVideoUrl;
      return next;
    });
  };

  const handlePickCatalogProduct = (productId: string) => {
    if (!activeLook) return;

    if (
      pickerMode === 'replace' &&
      selectedPinId &&
      activeLook.pins.some((p) => p.id === selectedPinId)
    ) {
      updateLook(activeLook.id, (look) => ({
        ...look,
        pins: look.pins.map((p) => (p.id === selectedPinId ? { ...p, productId } : p)),
      }));
      setPickerMode('closed');
      return;
    }

    if (activeLook.pins.length >= 4) return;
    if (activeLook.pins.some((p) => p.productId === productId)) {
      setPickerMode('closed');
      return;
    }
    const defaultCoords = [
      { x: 50, y: 32 },
      { x: 46, y: 62 },
      { x: 52, y: 14 },
      { x: 52, y: 80 },
    ];
    const slot = defaultCoords[activeLook.pins.length] || { x: 50, y: 50 };
    const newPin = { id: `pin-${Date.now()}`, productId, x: slot.x, y: slot.y };
    updateLook(activeLook.id, (look) => ({ ...look, pins: [...look.pins, newPin] }));
    setSelectedPinId(newPin.id);
    setPickerMode('closed');
  };

  const removePin = (pinId: string) => {
    if (!activeLook) return;
    const nextPins = activeLook.pins.filter((p) => p.id !== pinId);
    updateLook(activeLook.id, (look) => ({ ...look, pins: nextPins }));
    if (selectedPinId === pinId) {
      setSelectedPinId(nextPins[0]?.id || null);
    }
  };

  const activeSelectedPin = activeLook?.pins.find((p) => p.id === selectedPinId) || null;
  const activeSelectedProduct = activeSelectedPin
    ? productById.get(activeSelectedPin.productId)
    : null;

  return (
    <div className="space-y-6 text-white">
      {/* Sticky Header + Explicit Save / Discard Bar (Matches Live SAMO /admin Dark + .samo-admin-light!) */}
      <div className="sticky top-[62px] z-20 px-5 py-4 rounded-[14px] bg-[#18181C]/95 backdrop-blur-sm border border-zinc-800 flex flex-wrap items-center justify-between gap-3 shadow-lg">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-white leading-none">
              Runway Section
            </h1>
            {isDirty ? (
              <span
                data-testid="admin-runway-unsaved-badge"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/50 text-amber-300 font-mono-tabular text-[10px] font-medium uppercase tracking-[0.1em]"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                Unsaved changes
              </span>
            ) : savedToast ? (
              <span
                data-testid="admin-runway-saved-badge"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-600 text-[#ffffff] font-mono-tabular text-[10px] uppercase tracking-[0.12em]"
              >
                <Check className="w-3.5 h-3.5" />
                Saved to Store
              </span>
            ) : null}
          </div>
          <p className="text-[12.5px] text-zinc-400 mt-1">
            Edit freely below — changes only go live on your store when you click{' '}
            <strong className="text-zinc-200 font-medium">Save Changes</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isDirty && (
            <button
              type="button"
              data-testid="admin-runway-discard"
              disabled={isSaving}
              onClick={handleDiscardChanges}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-[8px] border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500 hover:text-white disabled:opacity-40 font-mono-tabular text-[10.5px] uppercase tracking-[0.1em] cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Discard</span>
            </button>
          )}

          {onResetDefaults && (
            <button
              type="button"
              disabled={isSaving}
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-[8px] border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-40 font-mono-tabular text-[10.5px] uppercase tracking-[0.1em] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}

          <button
            type="button"
            data-testid="admin-runway-save"
            disabled={!isDirty || isSaving}
            onClick={handleSaveChanges}
            className={`inline-flex items-center gap-2 h-10 px-4 rounded-[8px] font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors ${
              isDirty && !isSaving
                ? 'bg-white text-zinc-950 hover:bg-zinc-200 cursor-pointer shadow-xs'
                : 'bg-zinc-900 text-zinc-500 border border-zinc-800 cursor-not-allowed'
            }`}
          >
            {isSaving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>Save Changes</span>
              </>
            )}
          </button>
        </div>
      </div>

      {saveError && (
        <div className="p-3 rounded-[10px] bg-red-950/50 border border-red-700/70 flex items-center gap-2 text-[12px] text-red-200">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
          <span>{saveError}</span>
        </div>
      )}

      {/* SECTION 1: Visibility, Heading & Device Motion Styles */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 bg-[#18181C] border border-zinc-800 rounded-[14px] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.14em] text-white">
              Section Settings
            </h2>
            <button
              type="button"
              onClick={() => updateDraft((prev) => ({ ...prev, enabled: !prev.enabled }))}
              className={`px-3 py-1 rounded-full font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.12em] cursor-pointer ${
                draftConfig.enabled
                  ? 'bg-white text-zinc-950'
                  : 'bg-zinc-900 text-zinc-400 border border-zinc-700'
              }`}
            >
              <span>{draftConfig.enabled ? 'Visible' : 'Hidden'}</span>
            </button>
          </div>

          <div className="space-y-3">
            <label className="block">
              <span className="block font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-zinc-400 mb-1">
                Section Title
              </span>
              <input
                type="text"
                data-testid="admin-runway-title-input"
                value={draftConfig.title}
                placeholder="THE RUNWAY"
                onChange={(e) =>
                  updateDraft((prev) => ({ ...prev, title: e.target.value }))
                }
                className="w-full h-10 px-3 rounded-[8px] border border-zinc-700 bg-zinc-900 text-[16px] sm:text-[13px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-400"
              />
            </label>
            <label className="block">
              <span className="block font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-zinc-400 mb-1">
                Subtitle (Optional)
              </span>
              <input
                type="text"
                value={draftConfig.subtitle}
                placeholder="Leave empty for minimal editorial look"
                onChange={(e) =>
                  updateDraft((prev) => ({ ...prev, subtitle: e.target.value }))
                }
                className="w-full h-10 px-3 rounded-[8px] border border-zinc-700 bg-zinc-900 text-[16px] sm:text-[13px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-400"
              />
            </label>
          </div>
        </div>

        {/* Desktop Style */}
        <div className="lg:col-span-4 bg-[#18181C] border border-zinc-800 rounded-[14px] p-5 space-y-3">
          <div className="flex items-center gap-2 font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.14em] text-white">
            <Monitor className="w-4 h-4" />
            <span>Desktop Style</span>
          </div>
          <div className="space-y-2">
            {STYLE_OPTIONS.map((opt) => {
              const active = draftConfig.desktopStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateDraft((prev) => ({ ...prev, desktopStyle: opt.id }))}
                  className={`w-full text-left p-3 rounded-[10px] border cursor-pointer transition-colors ${
                    active
                      ? 'border-white bg-white text-zinc-950'
                      : 'border-zinc-800 bg-zinc-900/60 text-zinc-200 hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold">{opt.label}</span>
                    {active && <Check className="w-4 h-4" />}
                  </div>
                  <p className={`text-[11px] mt-0.5 ${active ? 'opacity-75' : 'text-zinc-400'}`}>
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mobile Style */}
        <div className="lg:col-span-4 bg-[#18181C] border border-zinc-800 rounded-[14px] p-5 space-y-3">
          <div className="flex items-center gap-2 font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.14em] text-white">
            <Smartphone className="w-4 h-4" />
            <span>Mobile Style</span>
          </div>
          <div className="space-y-2">
            {STYLE_OPTIONS.map((opt) => {
              const active = draftConfig.mobileStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateDraft((prev) => ({ ...prev, mobileStyle: opt.id }))}
                  className={`w-full text-left p-3 rounded-[10px] border cursor-pointer transition-colors ${
                    active
                      ? 'border-white bg-white text-zinc-950'
                      : 'border-zinc-800 bg-zinc-900/60 text-zinc-200 hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold">{opt.label}</span>
                    {active && <Check className="w-4 h-4" />}
                  </div>
                  <p className={`text-[11px] mt-0.5 ${active ? 'opacity-75' : 'text-zinc-400'}`}>
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* SECTION 2: Looks Lineup */}
      <div className="bg-[#18181C] border border-zinc-800 rounded-[14px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.14em] text-white">
            Looks Lineup ({draftConfig.looks.length})
          </h2>
          <button
            type="button"
            onClick={addNewLook}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[8px] bg-white text-zinc-950 hover:bg-zinc-200 font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.14em] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add New Look</span>
          </button>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-1">
          {draftConfig.looks.map((look, idx) => {
            const isSelected = activeLook?.id === look.id;
            return (
              <div
                key={look.id}
                onClick={() => {
                  setSelectedLookId(look.id);
                  setSelectedPinId(look.pins[0]?.id || null);
                  setPickerMode('closed');
                  setCutoutSummary(null);
                  setCutoutError(null);
                  setVideoSummary(null);
                  setVideoError(null);
                  setMotionPreviewOpen(false);
                }}
                className={`w-[152px] shrink-0 rounded-[11px] border p-2.5 cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-zinc-200 bg-zinc-900 ring-1 ring-zinc-300'
                    : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-600'
                }`}
              >
                <div className="relative h-32 rounded-[8px] bg-[#F2F2F3] flex items-end justify-center overflow-hidden mb-2">
                  {look.modelImageUrl ? (
                    <img
                      src={look.modelImageUrl}
                      alt={look.title}
                      loading="lazy"
                      className="h-full w-full object-contain object-bottom"
                    />
                  ) : (
                    <span className="text-[10px] font-mono-tabular uppercase text-zinc-500 pb-10">
                      No Cutout
                    </span>
                  )}
                  <span
                    className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#09090b] text-[#ffffff] font-mono-tabular text-[9px]"
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  {look.turnaroundVideoUrl && (
                    <span
                      title="Focus motion video attached"
                      className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-white/95 border border-zinc-200 text-zinc-900 font-mono-tabular text-[8.5px] font-semibold uppercase tracking-[0.06em]"
                    >
                      360°
                    </span>
                  )}
                </div>
                <div className="text-[12px] font-semibold text-white truncate">{look.title}</div>
                <div className="font-mono-tabular text-[10px] text-zinc-400 mt-0.5">
                  {look.pins.length} {look.pins.length === 1 ? 'item' : 'items'}
                </div>
                <div className="mt-2 flex items-center justify-between gap-1">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveLook(look.id, -1);
                      }}
                      aria-label="Move earlier"
                      className="w-6 h-6 rounded border border-zinc-700 text-zinc-200 flex items-center justify-center disabled:opacity-30 hover:border-zinc-400 cursor-pointer"
                    >
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === draftConfig.looks.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveLook(look.id, 1);
                      }}
                      aria-label="Move later"
                      className="w-6 h-6 rounded border border-zinc-700 text-zinc-200 flex items-center justify-center disabled:opacity-30 hover:border-zinc-400 cursor-pointer"
                    >
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={draftConfig.looks.length <= 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteLook(look.id);
                    }}
                    aria-label="Delete look"
                    className="w-6 h-6 rounded border border-zinc-700 text-zinc-400 hover:text-red-400 hover:border-red-500/60 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 3: 2-Step Look Editor (Left: Photo, Focus Motion Video & Drag Pins | Right: Worn Products) */}
      {activeLook && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* STEP 1: Photo, Alpha-Safe 68% Shrinker, Focus Motion Video & Drag-and-Drop Pins */}
          <div className="lg:col-span-5 bg-[#18181C] border border-zinc-800 rounded-[14px] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.14em] text-white">
                1. Model Photo &amp; Pin Positions
              </h3>
              {activeSelectedProduct && (
                <span className="font-mono-tabular text-[10px] text-zinc-400 truncate max-w-[180px]">
                  Selected: #{activeLook.pins.findIndex((p) => p.id === selectedPinId) + 1}{' '}
                  {activeSelectedProduct.name}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <label className="block flex-1">
                <span className="block font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-zinc-400 mb-1">
                  Look Name
                </span>
                <input
                  type="text"
                  data-testid="admin-look-title-input"
                  value={activeLook.title}
                  onChange={(e) =>
                    updateLook(activeLook.id, (l) => ({ ...l, title: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-[8px] border border-zinc-700 bg-zinc-900 text-[16px] sm:text-[13px] text-white focus:outline-none focus:border-zinc-400"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  const slug = activeLook.title
                    .trim()
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-+|-+$/g, '');
                  const basePath =
                    window.location.pathname && !window.location.pathname.startsWith('/admin')
                      ? window.location.pathname
                      : '/home';
                  const url = `${window.location.origin}${basePath}?look=${encodeURIComponent(slug || activeLook.id)}`;
                  let copied = false;
                  try {
                    if (navigator.clipboard?.writeText) {
                      navigator.clipboard.writeText(url).catch(() => {});
                      copied = true;
                    }
                  } catch {
                    copied = false;
                  }
                  if (!copied && typeof document !== 'undefined') {
                    try {
                      const ta = document.createElement('textarea');
                      ta.value = url;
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
                  setCopiedLookId(activeLook.id);
                  window.setTimeout(() => setCopiedLookId(null), 1800);
                }}
                title="Copy Instagram Story / Reel deep-link for this look"
                className="mt-5 shrink-0 h-10 px-3 rounded-[8px] border border-zinc-700 bg-zinc-900 hover:border-zinc-400 font-mono-tabular text-[10px] uppercase tracking-[0.1em] text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedLookId === activeLook.id ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>

            {/* Crystal-Clear Drag Instruction Bar */}
            <div className="px-3 py-2 rounded-[8px] bg-zinc-900/60 border border-zinc-800 flex items-center gap-2 text-[11.5px] text-zinc-300">
              <GripVertical className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span>
                {activeLook.pins.length > 0
                  ? 'Drag any number directly onto the garment on the model (or tap a number, then tap the garment).'
                  : 'Add a product on the right first, then drag its number onto the model.'}
              </span>
            </div>

            {/* Bright Checkerboard Model Stage (always bright so dark luxury garments stay crystal clear!) */}
            <div
              ref={canvasRef}
              onClick={handleCanvasClick}
              className="relative mx-auto w-full max-w-[300px] aspect-[560/810] rounded-[12px] border border-zinc-700 overflow-hidden select-none touch-none"
              style={{
                backgroundImage:
                  'linear-gradient(45deg, #f2f2f4 25%, transparent 25%), linear-gradient(-45deg, #f2f2f4 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f2f2f4 75%), linear-gradient(-45deg, transparent 75%, #f2f2f4 75%)',
                backgroundSize: '20px 20px',
                backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                backgroundColor: '#ffffff',
              }}
            >
              {activeLook.modelImageUrl ? (
                <img
                  src={activeLook.modelImageUrl}
                  alt={activeLook.title}
                  draggable={false}
                  className="h-full w-full object-contain object-bottom pointer-events-none"
                />
              ) : (
                <div className="h-full w-full flex items-center justify-center text-xs font-mono-tabular uppercase text-zinc-500 px-6 text-center">
                  Upload a transparent cutout below
                </div>
              )}

              {activeLook.pins.map((pin, idx) => {
                const isSelected = selectedPinId === pin.id;
                const isDragging = draggingPinId === pin.id;
                const linkedProduct = productById.get(pin.productId);
                return (
                  <button
                    key={pin.id}
                    type="button"
                    onPointerDown={(e) => handlePinPointerDown(e, pin.id)}
                    onPointerMove={(e) => handlePinPointerMove(e, pin.id)}
                    onPointerUp={(e) => handlePinPointerUp(e, pin.id)}
                    onPointerCancel={(e) => handlePinPointerUp(e, pin.id)}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Drag pin ${idx + 1} (${linkedProduct?.name || 'item'})`}
                    style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                    className={`group absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full font-mono-tabular text-[11px] font-bold flex items-center justify-center shadow-md touch-none transition-transform ${
                      isDragging
                        ? 'bg-[#09090b] text-[#ffffff] scale-125 ring-4 ring-zinc-950/25 cursor-grabbing z-30'
                        : isSelected
                          ? 'bg-[#09090b] text-[#ffffff] scale-110 ring-4 ring-zinc-950/15 cursor-grab z-20'
                          : 'bg-[#ffffff] text-[#09090b] border border-zinc-950/25 hover:scale-110 cursor-grab z-10'
                    }`}
                  >
                    <span>{idx + 1}</span>
                    {linkedProduct && (
                      <span
                        className={`pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-[#09090b] text-[#ffffff] font-mono-tabular text-[9px] uppercase tracking-[0.06em] whitespace-nowrap shadow transition-opacity ${
                          isDragging ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        {linkedProduct.name}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Alpha-Safe ~68% Cutout Auto-Shrinker Upload Box */}
            <div className="p-3.5 rounded-[10px] bg-zinc-900/60 border border-zinc-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={isShrinkingCutout}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[7px] bg-white text-zinc-950 hover:bg-zinc-200 disabled:opacity-50 font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.12em] cursor-pointer"
                >
                  {isShrinkingCutout ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Shrinking...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Cutout Photo</span>
                    </>
                  )}
                </button>

                <span className="font-mono-tabular text-[9.5px] uppercase tracking-[0.1em] text-zinc-400">
                  Alpha-Safe ~68% Auto-Shrink
                </span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/webp,image/*"
                onChange={handleUploadModelFile}
                className="hidden"
              />

              {cutoutError && (
                <div className="p-2.5 rounded-[8px] bg-red-950/50 border border-red-700/70 flex items-start gap-2 text-[11px] text-red-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                  <span>{cutoutError}</span>
                </div>
              )}

              {cutoutSummary && (
                <div
                  data-testid="admin-cutout-shrink-summary"
                  className={`p-2.5 rounded-[8px] border flex items-start gap-2 text-[11px] leading-relaxed ${
                    cutoutSummary.hasTransparency
                      ? 'bg-zinc-900 border-zinc-700 text-zinc-200'
                      : 'bg-amber-950/40 border-amber-600/60 text-amber-200'
                  }`}
                >
                  {cutoutSummary.hasTransparency ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                  )}
                  <div className="space-y-0.5">
                    <div className="font-mono-tabular text-[10.5px] font-medium text-white">
                      {formatRunwayFileSize(cutoutSummary.originalBytes)} →{' '}
                      {formatRunwayFileSize(cutoutSummary.compressedBytes)}
                      {cutoutSummary.reductionPercent > 0
                        ? ` (-${cutoutSummary.reductionPercent}%)`
                        : ' (Kept crisp)'}{' '}
                      · {cutoutSummary.width}×{cutoutSummary.height} {cutoutSummary.formatLabel}
                    </div>
                    {!cutoutSummary.hasTransparency && (
                      <div>
                        Solid background detected — remove background first (iPhone Photos hold →
                        Save Image, or Photoroom / remove.bg) so models overlap cleanly.
                      </div>
                    )}
                    {cutoutSummary.usedSafariPngFallback && (
                      <div className="text-zinc-400">
                        Safari alpha fallback preserved transparency as resized PNG.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {!cutoutSummary && (
                <p className="flex items-start gap-1.5 text-[11px] text-zinc-400 leading-relaxed">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-500" />
                  <span>
                    Upload a full-body <strong className="text-zinc-200">transparent PNG or WebP</strong>.
                    Auto-Shrink proportionally sizes to{' '}
                    <strong className="text-zinc-200">560×810 transparent WebP</strong> (~68%
                    smaller, strict quality floor — never blurs, never flattens to JPEG).
                  </span>
                </p>
              )}

              {cutoutPresets.length > 0 && (
                <div>
                  <div className="font-mono-tabular text-[9px] uppercase tracking-[0.14em] text-zinc-400 mb-1">
                    Quick preview with ready SAMO cutout
                  </div>
                  <select
                    value={
                      cutoutPresets.some((p) => p.url === activeLook.modelImageUrl)
                        ? activeLook.modelImageUrl
                        : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) {
                        queueMediaForDeferredDelete(activeLook.modelImageUrl);
                        setCutoutSummary(null);
                        setCutoutError(null);
                        updateLook(activeLook.id, (l) => ({
                          ...l,
                          modelImageUrl: e.target.value,
                        }));
                      }
                    }}
                    className="w-full h-9 px-2.5 rounded-[7px] border border-zinc-700 bg-zinc-900 text-[16px] sm:text-[12px] text-white"
                  >
                    <option value="">Uploaded custom cutout</option>
                    {cutoutPresets.map((preset) => (
                      <option key={preset.url} value={preset.url}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Optional Focus Motion Video Slot (Pre-warmed ONLY for active hero model!) */}
            <div
              data-testid="admin-360-video-slot"
              className="p-3.5 rounded-[10px] bg-zinc-900/60 border border-zinc-800 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.12em] text-white">
                  <Film className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Focus Motion Video (Optional)</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full font-mono-tabular text-[9px] uppercase tracking-[0.1em] ${
                    activeLook.turnaroundVideoUrl
                      ? 'bg-emerald-600 text-[#ffffff]'
                      : 'bg-zinc-900 border border-zinc-700 text-zinc-400'
                  }`}
                >
                  {activeLook.turnaroundVideoUrl ? 'Attached' : 'Still only'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isUploadingVideo}
                  onClick={() => videoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[7px] border border-zinc-700 bg-zinc-900 hover:border-zinc-400 text-zinc-100 disabled:opacity-50 font-mono-tabular text-[10px] uppercase tracking-[0.11em] cursor-pointer"
                >
                  {isUploadingVideo ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Uploading...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {activeLook.turnaroundVideoUrl ? 'Replace .MP4' : 'Upload .MP4 Video'}
                      </span>
                    </>
                  )}
                </button>

                {activeLook.turnaroundVideoUrl && (
                  <>
                    <button
                      type="button"
                      data-testid="admin-preview-motion-btn"
                      onClick={() => setMotionPreviewOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[7px] bg-white text-zinc-950 hover:bg-zinc-200 font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.1em] cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      <span>{motionPreviewOpen ? 'Hide Preview' : 'Preview Motion'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleRemoveTurnaroundVideo}
                      className="inline-flex items-center gap-1 h-9 px-2.5 rounded-[7px] border border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-red-400 hover:border-red-500/60 font-mono-tabular text-[10px] uppercase tracking-[0.1em] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  </>
                )}
              </div>

              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                onChange={handleUploadTurnaroundVideo}
                className="hidden"
              />

              {motionPreviewOpen && activeLook.turnaroundVideoUrl && (
                <AdminMotionPreview
                  videoUrl={activeLook.turnaroundVideoUrl}
                  cutoutUrl={activeLook.modelImageUrl}
                  title={activeLook.title}
                  onClose={() => setMotionPreviewOpen(false)}
                />
              )}

              <label className="block">
                <span className="block font-mono-tabular text-[9px] uppercase tracking-[0.12em] text-zinc-400 mb-1">
                  Or paste direct .mp4 URL
                </span>
                <input
                  type="url"
                  data-testid="admin-360-video-url-input"
                  value={
                    activeLook.turnaroundVideoUrl &&
                    !activeLook.turnaroundVideoUrl.startsWith('blob:')
                      ? activeLook.turnaroundVideoUrl
                      : ''
                  }
                  placeholder="https://images.samoweave.com/..."
                  onChange={(e) => {
                    const nextVal = e.target.value.trim();
                    if (!nextVal) {
                      handleRemoveTurnaroundVideo();
                    } else {
                      queueMediaForDeferredDelete(activeLook.turnaroundVideoUrl);
                      setVideoError(null);
                      updateLook(activeLook.id, (l) => ({
                        ...l,
                        turnaroundVideoUrl: nextVal,
                      }));
                    }
                  }}
                  className="w-full h-9 px-2.5 rounded-[7px] border border-zinc-700 bg-zinc-900 text-[16px] sm:text-[12px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-400"
                />
              </label>

              {videoError && (
                <div className="p-2 rounded-[7px] bg-red-950/50 border border-red-700/70 text-[11px] text-red-200">
                  {videoError}
                </div>
              )}

              {activeLook.turnaroundVideoUrl && !motionPreviewOpen && (
                <div className="flex items-center gap-3 p-2.5 rounded-[8px] bg-zinc-900 border border-zinc-800">
                  <div className="w-12 h-[70px] rounded-[6px] bg-[#FAFAFA] border border-zinc-300 overflow-hidden shrink-0 flex items-center justify-center">
                    <video
                      src={activeLook.turnaroundVideoUrl}
                      poster={activeLook.modelImageUrl}
                      muted
                      playsInline
                      loop
                      autoPlay
                      className="w-full h-full object-contain mix-blend-multiply"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="font-mono-tabular text-[10px] font-semibold uppercase text-white">
                      2-Phase Motion Ready
                    </div>
                    {videoSummary && (
                      <div
                        className={`font-mono-tabular text-[10px] ${
                          videoSummary.isLarge ? 'text-amber-400' : 'text-zinc-400'
                        }`}
                      >
                        {formatRunwayFileSize(videoSummary.sizeBytes)}
                        {videoSummary.isLarge
                          ? ' — consider compressing under 1.5 MB for fastest mobile play'
                          : ' · lightweight'}
                      </div>
                    )}
                    <div className="text-[10.5px] text-zinc-400 leading-snug">
                      Plays first half on click → pauses to show numbered pins → plays second half
                      smoothly back on exit.
                    </div>
                  </div>
                </div>
              )}

              {!activeLook.turnaroundVideoUrl && (
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Upload a 4s round-trip studio <strong className="text-zinc-200">.mp4</strong> on
                  pure white (2s step forward + 2s return to starting pose, ~350–500 KB, no audio).
                  Automatically pauses halfway to show pins and moves back on click-out.
                </p>
              )}
            </div>
          </div>

          {/* STEP 2: Connected Garments (Only real pieces worn in this photo) */}
          <div className="lg:col-span-7 bg-[#18181C] border border-zinc-800 rounded-[14px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.14em] text-white">
                  2. Products Worn in This Photo ({activeLook.pins.length}/4)
                </h3>
                <p className="text-[12px] text-zinc-400 mt-0.5">
                  Connect only the items actually visible on the model. Each item gets a matching
                  number to drag on the photo.
                </p>
              </div>

              {activeLook.pins.length < 4 && (
                <button
                  type="button"
                  onClick={() => setPickerMode(pickerMode === 'add' ? 'closed' : 'add')}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[8px] bg-white text-zinc-950 hover:bg-zinc-200 font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.12em] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{pickerMode === 'add' ? 'Close Picker' : 'Add Product'}</span>
                </button>
              )}
            </div>

            {activeLook.pins.length === 0 ? (
              <div className="p-6 rounded-[10px] border border-dashed border-zinc-700 text-center space-y-2">
                <p className="text-[13px] font-medium text-zinc-200">No products linked yet</p>
                <p className="text-[12px] text-zinc-400">
                  Click <strong className="text-zinc-200">Add Product</strong> above to pick the
                  garment(s) the model is wearing.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeLook.pins.map((pin, idx) => {
                  const product = productById.get(pin.productId);
                  const isSelected = selectedPinId === pin.id;
                  return (
                    <div
                      key={pin.id}
                      onClick={() => setSelectedPinId(pin.id)}
                      className={`p-3 rounded-[10px] border flex items-center gap-3 cursor-pointer transition-colors ${
                        isSelected
                          ? 'border-zinc-300 bg-zinc-900'
                          : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-600'
                      }`}
                    >
                      <span
                        className="w-7 h-7 rounded-full bg-[#09090b] border border-zinc-700 text-[#ffffff] font-mono-tabular text-[11px] font-semibold flex items-center justify-center shrink-0"
                      >
                        {idx + 1}
                      </span>

                      {product ? (
                        <>
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            className="w-11 h-14 rounded-[7px] object-cover bg-[#F2F2F3] shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono-tabular text-[9.5px] tracking-[0.12em] uppercase text-zinc-400">
                                {product.category}
                              </span>
                              {product.hiddenFromStore && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono-tabular text-[8.5px] uppercase">
                                  Hidden in Store
                                </span>
                              )}
                            </div>
                            <div className="font-mono-tabular text-[11.5px] font-semibold uppercase text-white truncate">
                              {product.name}
                            </div>
                            <div className="font-mono-tabular text-[11px] text-zinc-400 mt-0.5">
                              ${getEffectiveProductPrice(product).effectivePrice.toLocaleString()}
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="flex-1 text-[12px] text-red-400">Product not found</div>
                      )}

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPinId(pin.id);
                            setPickerMode('replace');
                          }}
                          className="h-8 px-2.5 rounded-[7px] border border-zinc-700 bg-zinc-900 hover:border-zinc-400 font-mono-tabular text-[10px] uppercase tracking-[0.08em] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Change</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removePin(pin.id);
                          }}
                          aria-label="Remove item from look"
                          className="w-8 h-8 rounded-[7px] border border-zinc-700 text-zinc-400 hover:text-red-400 hover:border-red-500/60 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Inline SAMO Product Picker (appears cleanly when Adding or Changing a product) */}
            {pickerMode !== 'closed' && (
              <div className="pt-4 border-t border-zinc-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-tabular text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white">
                    {pickerMode === 'replace'
                      ? `Choose replacement for Pin #${activeLook.pins.findIndex((p) => p.id === selectedPinId) + 1}`
                      : 'Select a SAMO product to add'}
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="h-9 px-2.5 rounded-[7px] border border-zinc-700 bg-zinc-900 text-[16px] sm:text-[12px] text-white"
                    >
                      <option value="ALL">All Categories</option>
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Search..."
                        value={productQuery}
                        onChange={(e) => setProductQuery(e.target.value)}
                        className="h-9 pl-8 pr-3 w-36 sm:w-44 rounded-[7px] border border-zinc-700 bg-zinc-900 text-[16px] sm:text-[12px] text-white placeholder:text-zinc-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[300px] overflow-y-auto pr-1">
                  {filteredCatalog.map((prod) => {
                    const pricing = getEffectiveProductPrice(prod);
                    const alreadyLinked = activeLook.pins.some((p) => p.productId === prod.id);
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => handlePickCatalogProduct(prod.id)}
                        className={`p-2 rounded-[9px] border text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
                          alreadyLinked
                            ? 'border-zinc-300 bg-zinc-900'
                            : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-500'
                        }`}
                      >
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          loading="lazy"
                          className="w-10 h-12 rounded-[6px] object-cover bg-[#F2F2F3] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-mono-tabular text-[10.5px] font-medium uppercase text-white truncate">
                            {prod.name}
                          </div>
                          <div className="font-mono-tabular text-[10px] text-zinc-400">
                            {prod.category} · ${pricing.effectivePrice.toLocaleString()}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono-tabular text-[9.5px] uppercase tracking-[0.08em] text-zinc-400">
                          {alreadyLinked ? 'Added' : 'Select'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
