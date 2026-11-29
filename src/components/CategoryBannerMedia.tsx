import React, { useCallback, useEffect, useRef, useState } from 'react';
import { resolveBannerMediaPair } from '../utils/catalogLogic';
import { ProductImage } from './ProductImage';

export interface CategoryBannerMediaProps {
  imageUrl?: string;
  desktopImageUrl?: string;
  videoUrl?: string;
  desktopVideoUrl?: string;
  alt: string;
  categoryName: string;
  className?: string;
  lazyVideo?: boolean;
}

export const CategoryBannerMedia: React.FC<CategoryBannerMediaProps> = ({
  imageUrl,
  desktopImageUrl,
  videoUrl,
  desktopVideoUrl,
  alt,
  categoryName,
  className = 'h-full w-full object-cover object-center',
  lazyVideo = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playInFlightRef = useRef<boolean>(false);

  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );
  const [videoFailed, setVideoFailed] = useState<boolean>(false);
  const [shouldLoadVideo, setShouldLoadVideo] = useState<boolean>(() => !lazyVideo);
  const [isIntersecting, setIsIntersecting] = useState<boolean>(() => !lazyVideo);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let lastIsDesktop = window.innerWidth >= 1024;
    setIsDesktopViewport(lastIsDesktop);

    const handleResize = () => {
      const nextIsDesktop = window.innerWidth >= 1024;
      if (nextIsDesktop !== lastIsDesktop) {
        lastIsDesktop = nextIsDesktop;
        setIsDesktopViewport(nextIsDesktop);
      }
    };

    window.addEventListener('resize', handleResize, { passive: true });
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const resolvedVideoPair = resolveBannerMediaPair(videoUrl, desktopVideoUrl, '');
  const resolvedImagePair = resolveBannerMediaPair(imageUrl, desktopImageUrl, '');

  const activeVideoUrl = isDesktopViewport
    ? resolvedVideoPair.desktopUrl
    : resolvedVideoPair.mobileUrl;

  const activeImageUrl = isDesktopViewport
    ? resolvedImagePair.desktopUrl
    : resolvedImagePair.mobileUrl;

  const posterUrl =
    activeImageUrl && !activeImageUrl.startsWith('studio://')
      ? activeImageUrl
      : undefined;

  useEffect(() => {
    setVideoFailed(false);
    playInFlightRef.current = false;
  }, [activeVideoUrl]);

  useEffect(() => {
    if (!lazyVideo) {
      setShouldLoadVideo(true);
      setIsIntersecting(true);
      return;
    }

    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldLoadVideo(true);
      setIsIntersecting(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setShouldLoadVideo(true);
          setIsIntersecting(true);
        } else {
          setIsIntersecting(false);
        }
      },
      { rootMargin: '150px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [lazyVideo, activeVideoUrl]);

  const showVideo = Boolean(activeVideoUrl && !videoFailed);

  const attemptAutoplay = useCallback(() => {
    const vid = videoRef.current;
    if (!vid || !showVideo || playInFlightRef.current) return;
    if (lazyVideo && !isIntersecting) return;
    if (!vid.paused) return;

    vid.defaultMuted = true;
    vid.muted = true;
    vid.playsInline = true;
    playInFlightRef.current = true;
    const playPromise = vid.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          playInFlightRef.current = false;
        })
        .catch(() => {
          playInFlightRef.current = false;
        });
    } else {
      playInFlightRef.current = false;
    }
  }, [showVideo, lazyVideo, isIntersecting]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !showVideo) return;

    if (lazyVideo && !isIntersecting) {
      if (!vid.paused) {
        vid.pause();
      }
      return;
    }

    vid.defaultMuted = true;
    vid.muted = true;
    vid.playsInline = true;
    vid.setAttribute('muted', '');
    vid.setAttribute('playsinline', '');
    vid.setAttribute('webkit-playsinline', '');

    if (vid.readyState >= 2) {
      attemptAutoplay();
    }

    const handleFirstInteraction = () => {
      const currentVid = videoRef.current;
      if (currentVid && currentVid.paused) {
        attemptAutoplay();
      }
    };

    window.addEventListener('touchstart', handleFirstInteraction, {
      passive: true,
      once: true,
    });
    window.addEventListener('scroll', handleFirstInteraction, {
      passive: true,
      once: true,
    });

    return () => {
      window.removeEventListener('touchstart', handleFirstInteraction);
      window.removeEventListener('scroll', handleFirstInteraction);
    };
  }, [activeVideoUrl, showVideo, shouldLoadVideo, lazyVideo, isIntersecting, attemptAutoplay]);

  return (
    <div ref={containerRef} className="h-full w-full relative overflow-hidden">
      {showVideo ? (
        shouldLoadVideo ? (
          <video
            key={activeVideoUrl}
            ref={videoRef}
            src={activeVideoUrl}
            poster={posterUrl}
            autoPlay
            loop
            muted
            playsInline
            preload={lazyVideo ? 'metadata' : 'auto'}
            onLoadedData={attemptAutoplay}
            onCanPlay={attemptAutoplay}
            onError={() => {
              setVideoFailed(true);
            }}
            className={`${className} pointer-events-none`}
          />
        ) : resolvedImagePair.hasAnyMedia ? (
          <ProductImage
            src={resolvedImagePair.mobileUrl}
            desktopSrc={resolvedImagePair.desktopUrl}
            alt={alt}
            category={categoryName}
            styleType="Fine Leather"
            className={className}
          />
        ) : (
          <div className="h-full w-full bg-zinc-900 flex items-center justify-center text-[10px] font-mono-tabular uppercase tracking-widest text-zinc-400">
            Video Preview
          </div>
        )
      ) : (
        <ProductImage
          src={resolvedImagePair.mobileUrl}
          desktopSrc={resolvedImagePair.desktopUrl}
          alt={alt}
          category={categoryName}
          styleType="Fine Leather"
          className={className}
        />
      )}
    </div>
  );
};
