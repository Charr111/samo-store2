import React, { useEffect, useRef, useState } from 'react';

export const SIGNAL_MOTION_IMAGE_URL =
  'https://images.samoweave.com/products/1795531272489-img-9017.jpg';

export const SignalMotionSection: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const leftWordRef = useRef<HTMLSpanElement | null>(null);
  const rightWordRef = useRef<HTMLSpanElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const scrimRef = useRef<HTMLDivElement | null>(null);
  const headlineRef = useRef<HTMLDivElement | null>(null);

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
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
    if (typeof window === 'undefined' || reducedMotion) return;

    let rafId: number | null = null;

    const update = () => {
      rafId = null;
      const section = sectionRef.current;
      if (!section) return;
      const rect = section.getBoundingClientRect();
      const stageHeight = stageRef.current?.offsetHeight || window.innerHeight;
      const scrollable = Math.max(1, section.offsetHeight - stageHeight);
      const rawP = Math.min(1, Math.max(0, -rect.top / scrollable));

      const expandP = Math.min(1, rawP / 0.8);
      const e = 1 - Math.pow(1 - expandP, 2.2);
      const isDesktop = window.innerWidth >= 768;

      // Split words part outward smoothly and fade out near full expansion
      const wordOffsetVw = e * (isDesktop ? 48 : 56);
      const wordOpacity = Math.max(
        0,
        Math.min(1, 1 - Math.max(0, (e - 0.55) / 0.35))
      );
      if (leftWordRef.current) {
        leftWordRef.current.style.transform = `translate3d(${-wordOffsetVw}vw, 0, 0)`;
        leftWordRef.current.style.opacity = String(wordOpacity);
      }
      if (rightWordRef.current) {
        rightWordRef.current.style.transform = `translate3d(${wordOffsetVw}vw, 0, 0)`;
        rightWordRef.current.style.opacity = String(wordOpacity);
      }

      // Single center photo emerges smoothly between SIGNAL & MOTION and expands full-screen
      const startV = isDesktop ? 45.5 : 43.5;
      const startH = isDesktop ? 46.5 : 42.5;
      const vInset = startV * (1 - e);
      const hInset = startH * (1 - e);
      const radiusPx = 10 * (1 - e);
      const frameOpacity = Math.min(1, Math.max(0, (rawP - 0.015) / 0.07));
      if (frameRef.current) {
        frameRef.current.style.clipPath = `inset(${vInset.toFixed(2)}% ${hInset.toFixed(2)}% ${vInset.toFixed(2)}% ${hInset.toFixed(2)}% round ${radiusPx.toFixed(1)}px)`;
        frameRef.current.style.opacity = String(frameOpacity);
      }

      // Subtle cinematic zoom pull-back inside the frame
      if (imgRef.current) {
        const imgScale = 1.18 - e * 0.14;
        imgRef.current.style.transform = `translate3d(0, 0, 0) scale(${imgScale.toFixed(4)})`;
      }
      if (scrimRef.current) {
        scrimRef.current.style.opacity = String(0.15 + e * 0.85);
      }

      // Headline fades in cleanly once the image opens wide
      const textP = Math.min(1, Math.max(0, (rawP - 0.5) / 0.32));
      if (headlineRef.current) {
        headlineRef.current.style.opacity = String(textP);
        headlineRef.current.style.transform = `translate3d(0, ${((1 - textP) * 24).toFixed(1)}px, 0)`;
      }
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [reducedMotion]);

  if (reducedMotion) {
    return (
      <section
        aria-label="Signal Motion"
        className="samo-signal-motion-reduced relative w-full h-[78svh] min-h-[500px] max-h-[820px] bg-zinc-950 overflow-hidden"
      >
        <img
          src={SIGNAL_MOTION_IMAGE_URL}
          alt="SAMO tactile fabric editorial"
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-top"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-black/38 to-black/30"
        />
        <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center px-6 text-center">
          <h2
            className="font-display font-extrabold uppercase text-white tracking-[-0.025em] leading-[0.94] drop-shadow-[0_2px_20px_rgba(0,0,0,0.38)]"
            style={{ fontSize: 'clamp(2.25rem, 6.2vw, 5.25rem)' }}
          >
            THE FABRIC
            <br className="sm:hidden" /> DECIDES
            <br />
            THE SILHOUETTE
          </h2>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={sectionRef}
      aria-label="Signal Motion"
      className="samo-signal-motion-runway relative w-full h-[215svh] bg-white"
    >
      <div
        ref={stageRef}
        className="samo-signal-motion-stage sticky top-0 h-[100svh] w-full overflow-hidden bg-white flex items-center justify-center"
      >
        {/* Layer 1: Split Words SIGNAL & MOTION */}
        <div className="relative z-10 pointer-events-none select-none flex items-center justify-center gap-3 sm:gap-5 px-4">
          <span
            ref={leftWordRef}
            className="font-display font-extrabold uppercase text-zinc-950 tracking-[-0.03em] leading-none whitespace-nowrap will-change-transform"
            style={{ fontSize: 'clamp(2.35rem, 8.8vw, 7.25rem)' }}
          >
            SIGNAL
          </span>
          <span
            ref={rightWordRef}
            className="font-display font-extrabold uppercase text-zinc-950 tracking-[-0.03em] leading-none whitespace-nowrap will-change-transform"
            style={{ fontSize: 'clamp(2.35rem, 8.8vw, 7.25rem)' }}
          >
            MOTION
          </span>
        </div>

        {/* Layer 2: Expanding Center Photo Frame */}
        <div
          ref={frameRef}
          style={{
            clipPath: 'inset(45.50% 46.50% 45.50% 46.50% round 10.0px)',
            opacity: 0,
          }}
          className="z-20 absolute inset-0 overflow-hidden will-change-[clip-path,opacity]"
        >
          <img
            ref={imgRef}
            src={SIGNAL_MOTION_IMAGE_URL}
            alt="SAMO tactile fabric editorial"
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            style={{ transform: 'translate3d(0, 0, 0) scale(1.1800)' }}
            className="h-full w-full object-cover object-top will-change-transform"
          />
          <div
            ref={scrimRef}
            aria-hidden="true"
            style={{ opacity: 0.15 }}
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-black/38 to-black/30"
          />
        </div>

        {/* Layer 3: Centered Editorial Headline */}
        <div
          ref={headlineRef}
          style={{ opacity: 0, transform: 'translate3d(0, 24.0px, 0)' }}
          className="z-30 pointer-events-none select-none absolute inset-0 flex items-center justify-center px-6 text-center"
        >
          <h2
            className="font-display font-extrabold uppercase text-white tracking-[-0.025em] leading-[0.94] drop-shadow-[0_2px_20px_rgba(0,0,0,0.38)] will-change-[transform,opacity]"
            style={{ fontSize: 'clamp(2.25rem, 6.2vw, 5.25rem)' }}
          >
            THE FABRIC
            <br className="sm:hidden" /> DECIDES
            <br />
            THE SILHOUETTE
          </h2>
        </div>
      </div>
    </section>
  );
};
