"use client";

import { useEffect, useRef } from "react";

const COLORS = ["#f3d98b", "#e8b84a", "#fff3c9", "#f7a8b8", "#a9c7ff", "#ffffff"];

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  ttl: number;
  color: string;
};

/**
 * Decorative fireworks drawn on a canvas behind the page content.
 * `intensity` is roughly bursts per second. Shows nothing for people who
 * have asked their device to reduce motion.
 */
export function Fireworks({
  intensity = 0.6,
  className,
}: {
  intensity?: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let width = 0;
    let height = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    let particles: Particle[] = [];
    const burst = () => {
      const x = width * (0.15 + Math.random() * 0.7);
      const y = height * (0.12 + Math.random() * 0.4);
      const color = COLORS[Math.floor(Math.random() * COLORS.length)];
      const count = 36 + Math.floor(Math.random() * 24);
      const speed = 1.6 + Math.random() * 1.8;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count;
        const v = speed * (0.55 + Math.random() * 0.6);
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * v,
          vy: Math.sin(angle) * v,
          life: 0,
          ttl: 55 + Math.random() * 35,
          color,
        });
      }
    };

    let frame = 0;
    let last = performance.now();
    let untilNext = 0.2;
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      untilNext -= dt;
      if (untilNext <= 0 && !document.hidden) {
        burst();
        untilNext = (0.5 + Math.random()) / intensity;
      }

      ctx.clearRect(0, 0, width, height);
      particles = particles.filter((p) => p.life < p.ttl);
      for (const p of particles) {
        p.life += 1;
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + 0.022;
        p.x += p.vx;
        p.y += p.vy;
        ctx.globalAlpha = Math.max(0, 1 - p.life / p.ttl);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`pointer-events-none absolute inset-0 h-full w-full ${className ?? ""}`}
    />
  );
}
