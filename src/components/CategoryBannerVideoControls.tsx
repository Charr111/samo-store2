import React, { useRef, useState } from 'react';
import { Film, Trash2 } from 'lucide-react';
import { uploadVideoFileToR2 } from '../utils/imageCompression';

export interface CategoryBannerVideoControlsProps {
  label: string;
  videoUrl?: string;
  desktopVideoUrl?: string;
  hasImage: boolean;
  onChangeVideoUrl: (url: string) => void;
  onUploadVideo: (url: string) => void;
  onRequestDeleteVideo: () => void;
  onChangeDesktopVideoUrl: (url: string) => void;
  onUploadDesktopVideo: (url: string) => void;
  onRequestDeleteDesktopVideo: () => void;
}

export const CategoryBannerVideoControls: React.FC<
  CategoryBannerVideoControlsProps
> = ({
  label,
  videoUrl = '',
  desktopVideoUrl = '',
  hasImage,
  onChangeVideoUrl,
  onUploadVideo,
  onRequestDeleteVideo,
  onChangeDesktopVideoUrl,
  onUploadDesktopVideo,
  onRequestDeleteDesktopVideo,
}) => {
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const desktopInputRef = useRef<HTMLInputElement | null>(null);

  const [uploadingMobile, setUploadingMobile] = useState(false);
  const [uploadingDesktop, setUploadingDesktop] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const hasMobileVideo = Boolean(videoUrl && videoUrl.trim());
  const hasDesktopVideo = Boolean(desktopVideoUrl && desktopVideoUrl.trim());
  const hasAnyVideo = hasMobileVideo || hasDesktopVideo;

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    isDesktop: boolean
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (isDesktop) {
      setUploadingDesktop(true);
    } else {
      setUploadingMobile(true);
    }
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const result = await uploadVideoFileToR2(file);
      if (isDesktop) {
        onUploadDesktopVideo(result.url);
        setStatusMessage(`✓ Uploaded Desktop Video (${result.sizeKB} KB)`);
      } else {
        onUploadVideo(result.url);
        setStatusMessage(`✓ Uploaded Video (${result.sizeKB} KB)`);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to upload video.';
      setErrorMessage(msg);
    } finally {
      if (isDesktop) {
        setUploadingDesktop(false);
        if (desktopInputRef.current) desktopInputRef.current.value = '';
      } else {
        setUploadingMobile(false);
        if (mobileInputRef.current) mobileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="pt-2.5 border-t border-zinc-800/80 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
          <Film className="w-3 h-3 shrink-0" />
          <span>
            Optional In-Feed Banner Video for {label} (.mp4 / .webm / .mov)
          </span>
        </label>
        <span
          className={`px-2 py-0.5 rounded text-[9px] font-mono-tabular uppercase tracking-wider border ${
            hasAnyVideo
              ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700/70'
              : 'bg-zinc-900 text-zinc-400 border-zinc-700'
          }`}
        >
          {hasAnyVideo
            ? hasImage
              ? 'Video Active · Image = Thumbnail'
              : 'Video Only Active'
            : 'Image Mode (No Video)'}
        </span>
      </div>

      {/* Primary / Mobile Video Input + Upload / Replace / Delete */}
      <div className="space-y-1.5">
        <input
          type="text"
          value={videoUrl}
          onChange={(e) => onChangeVideoUrl(e.target.value)}
          placeholder="Optional Primary / Mobile Video URL (.mp4 or .webm — plays immediately when category opens)"
          className="w-full px-2.5 py-1.5 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
        />
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={mobileInputRef}
            type="file"
            accept="video/*,.mp4,.webm,.mov,.hevc,.m4v"
            onChange={(e) => handleFileUpload(e, false)}
            aria-label={`Upload banner video for ${label} File Input`}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploadingMobile}
            onClick={() => mobileInputRef.current?.click()}
            aria-label={`Upload banner video for ${label}`}
            className="px-2.5 py-1.5 text-[10px] bg-white text-zinc-950 font-bold uppercase tracking-wider rounded-lg hover:bg-zinc-200 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5"
          >
            <Film className="w-3 h-3 shrink-0" />
            <span>
              {uploadingMobile
                ? 'Uploading Video...'
                : hasMobileVideo
                ? 'Replace Video'
                : 'Upload Video'}
            </span>
          </button>

          {hasMobileVideo && (
            <button
              type="button"
              onClick={onRequestDeleteVideo}
              className="px-2.5 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-red-200 border border-red-800/70 text-[10px] font-bold uppercase tracking-wider cursor-pointer inline-flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3 shrink-0" />
              <span>Delete Video</span>
            </button>
          )}
        </div>
      </div>

      {/* Optional Desktop Video Override */}
      <div className="pt-1.5 border-t border-zinc-800/60 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400">
            Optional Desktop Video Override (Displays on Desktop &ge; 1024px; falls back to Mobile video if empty)
          </label>
          <span className="text-[9px] font-mono-tabular uppercase tracking-wider text-zinc-500">
            {hasDesktopVideo ? 'Custom Desktop Video' : 'Using Mobile Video'}
          </span>
        </div>
        <input
          type="text"
          value={desktopVideoUrl}
          onChange={(e) => onChangeDesktopVideoUrl(e.target.value)}
          placeholder="Optional Desktop Video URL (leave empty to use Mobile/Primary video on both)"
          className="w-full px-2.5 py-1.5 text-xs bg-zinc-900/80 border border-zinc-700 rounded-lg text-white focus:border-white focus:outline-none"
        />
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={desktopInputRef}
            type="file"
            accept="video/*,.mp4,.webm,.mov,.hevc,.m4v"
            onChange={(e) => handleFileUpload(e, true)}
            aria-label={`Upload desktop banner video for ${label} File Input`}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploadingDesktop}
            onClick={() => desktopInputRef.current?.click()}
            aria-label={`Upload desktop banner video for ${label}`}
            className="px-2.5 py-1.5 text-[10px] bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 font-bold uppercase tracking-wider rounded-lg disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5"
          >
            <Film className="w-3 h-3 shrink-0" />
            <span>
              {uploadingDesktop
                ? 'Uploading Video...'
                : hasDesktopVideo
                ? 'Replace Desktop Video'
                : 'Upload Desktop Video'}
            </span>
          </button>

          {hasDesktopVideo && (
            <button
              type="button"
              onClick={onRequestDeleteDesktopVideo}
              className="px-2.5 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-red-200 border border-red-800/70 text-[10px] font-bold uppercase tracking-wider cursor-pointer inline-flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3 shrink-0" />
              <span>Delete Desktop Video</span>
            </button>
          )}
        </div>
      </div>

      {statusMessage && (
        <div className="text-[10px] text-emerald-400 font-mono-tabular">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div className="text-[10px] text-red-400 font-medium">
          {errorMessage}
        </div>
      )}
    </div>
  );
};
