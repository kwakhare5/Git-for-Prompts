'use client';

import { useEffect, useRef } from 'react';

/**
 * Animated staggered dot-wave canvas confined strictly to the hero band.
 * Dots remain soft at rest while a smooth, fluid diagonal wave displaces
 * positions, size, and brightness across the hero margins and behind the
 * merged top navbar. Stops automatically off-screen, hidden, or under
 * prefers-reduced-motion.
 */
export function HeroLensWave() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let isVisible = true;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (timeMs: number) => {
      if (width <= 0 || height <= 0) return;

      const t = timeMs * 0.001;
      ctx.clearRect(0, 0, width, height);

      const stepX = 24;
      const stepY = 22;
      const halfWidth = width * 0.5;
      const focusHeight = Math.min(height, 640);

      for (let baseY = 12; baseY < height - 16; baseY += stepY) {
        const rowIdx = Math.round(baseY / stepY);
        const stagger = (rowIdx % 2) * (stepX * 0.5);

        const bottomFade = Math.max(0, Math.min(1, (height - baseY) / 96));
        const lowerTaper =
          baseY <= focusHeight
            ? 1
            : Math.max(0.32, 1 - ((baseY - focusHeight) / Math.max(180, height - focusHeight)) * 0.68);
        const verticalMask = bottomFade * lowerTaper;
        if (verticalMask <= 0.02) continue;

        for (let baseX = 12 + stagger; baseX < width - 12; baseX += stepX) {
          const nx = (baseX - halfWidth) / Math.max(1, halfWidth);
          const sideFade = Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(nx)), 3.2));
          if (sideFade <= 0.02) continue;

          // Keep central headline & CTA readable while letting waves roll cleanly across the flanks
          const dyCenter = (baseY - 230) / 145;
          const headlineDist = Math.hypot(nx * 1.12, dyCenter);
          const centerQuiet = Math.min(1, 0.28 + headlineDist * 0.8);

          const mask = verticalMask * sideFade * centerQuiet;
          if (mask <= 0.02) continue;

          // Broad fluid wave sweeping diagonally so motion is clearly readable
          const sweep = Math.sin(baseX * 0.011 - baseY * 0.008 - t * 1.95) * 0.5 + 0.5;
          const cross = Math.cos(baseX * 0.007 + baseY * 0.011 + t * 1.15) * 0.5 + 0.5;
          const crest = Math.pow(sweep, 2.4) * 0.78 + Math.pow(cross, 2.0) * 0.22;

          // Gentle physical undulation on passing crests makes the wave unmistakably alive
          const shiftX = Math.cos(baseY * 0.016 - t * 1.45) * (2.5 + crest * 4.5);
          const shiftY = Math.sin(baseX * 0.013 - t * 1.85) * (3 + crest * 5.5);

          const x = baseX + shiftX;
          const y = baseY + shiftY;

          // Soft resting dots (0.025) with calm darker wave crests
          const radius = 0.55 + crest * 1.25;
          const alpha = (0.025 + crest * 0.125) * mask;
          if (alpha < 0.01) continue;

          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(244, 244, 245, ${alpha.toFixed(3)})`;
          ctx.fill();
        }
      }
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (reducedMotion || document.hidden || !isVisible) {
        stopLoop();
        drawFrame(1200);
        return;
      }
      if (rafId !== 0) return;
      const tick = (now: number) => {
        drawFrame(now);
        if (!reducedMotion && !document.hidden && isVisible) {
          rafId = requestAnimationFrame(tick);
        } else {
          rafId = 0;
        }
      };
      rafId = requestAnimationFrame(tick);
    };

    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (reducedMotion || document.hidden || !isVisible) {
        drawFrame(1200);
      }
    });
    resizeObserver.observe(container);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        startLoop();
      },
      { threshold: 0.01 }
    );
    intersectionObserver.observe(container);

    const handleVisibilityChange = () => startLoop();
    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      startLoop();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    motionQuery.addEventListener('change', handleMotionChange);

    resize();
    startLoop();

    return () => {
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 75% 48% at 50% 28%, rgba(9,9,11,0.34) 0%, rgba(9,9,11,0.025) 58%, rgba(9,9,11,0.65) 100%)',
        }}
      />
    </div>
  );
}
