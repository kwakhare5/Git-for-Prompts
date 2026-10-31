'use client';

import { useEffect, useRef } from 'react';

/**
 * Animated drifting staggered dot-wave canvas confined to the hero band.
 * Extends cleanly behind the merged top navbar, dims ~2% below peak contrast,
 * fades radially around headline copy and boundaries, and halts automatically
 * when off-screen, hidden, or when prefers-reduced-motion is enabled.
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
      const stepY = 21;
      // Wrap Y on 2*stepY so alternating row stagger never flickers at loop wrap
      const driftX = (t * 20) % stepX;
      const driftY = (t * 11) % (stepY * 2);

      const halfWidth = width * 0.5;
      const focusHeight = Math.min(height, 616);

      for (let baseY = -(stepY * 2); baseY < height + stepY * 2; baseY += stepY) {
        const y = baseY + driftY;
        if (y < 4 || y > height - 16) continue;

        const rowIdx = Math.round(baseY / stepY);
        const stagger = ((rowIdx % 2) + 2) % 2 === 1 ? stepX * 0.5 : 0;

        // Flows seamlessly from behind the fixed navbar, tapers along preview margins, vanishes before seam
        const bottomFade = Math.max(0, Math.min(1, (height - y) / 96));
        const lowerTaper =
          y <= focusHeight
            ? 1
            : Math.max(0.32, 1 - ((y - focusHeight) / Math.max(180, height - focusHeight)) * 0.68);
        const verticalMask = bottomFade * lowerTaper;
        if (verticalMask <= 0.02) continue;

        for (let baseX = -stepX; baseX < width + stepX; baseX += stepX) {
          const x = baseX + stagger + driftX;
          if (x < 4 || x > width - 4) continue;

          const nx = (x - halfWidth) / Math.max(1, halfWidth);
          const sideFade = Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(nx)), 3.2));
          if (sideFade <= 0.02) continue;

          // Keep central headline & CTA copy crisp while letting crests roll visibly around the halo
          const dyCenter = (y - 230) / 145;
          const headlineDist = Math.hypot(nx * 1.15, dyCenter);
          const centerQuiet = Math.min(1, 0.3 + headlineDist * 0.78);

          const mask = verticalMask * sideFade * centerQuiet;
          if (mask <= 0.02) continue;

          const primaryWave = Math.sin(x * 0.013 - y * 0.017 + t * 2.15) * 0.5 + 0.5;
          const secondaryWave = Math.cos(x * 0.008 + y * 0.012 - t * 1.25) * 0.5 + 0.5;
          const crest = Math.pow(primaryWave, 2.2) * 0.72 + Math.pow(secondaryWave, 1.8) * 0.28;

          const radius = 0.6 + crest * 1.55;
          const alpha = (0.03 + crest * 0.21) * mask;
          if (alpha < 0.012) continue;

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
            'radial-gradient(ellipse 75% 48% at 50% 28%, rgba(9,9,11,0.34) 0%, rgba(9,9,11,0.05) 55%, rgba(9,9,11,0.72) 100%)',
        }}
      />
    </div>
  );
}
