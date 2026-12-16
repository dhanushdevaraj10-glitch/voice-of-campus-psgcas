import React, { useEffect, useRef } from 'react';

/**
 * Renders a transparent 3D swirling blue/cyan/violet particle sphere on a HiDPI canvas
 * that floats over and around the PSG CAS crest.
 */
export function PsgParticleOrb({ size = 86 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const baseRadius = size * 0.38;

    // Seed spherical particles arranged across swirling energy ribbons + outer halo dust
    const particles = [];
    const total = 240;
    for (let i = 0; i < total; i++) {
      const isRibbon = i < 160;
      const isHaloDust = i >= 210;
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = isRibbon
        ? Math.acos(2 * v - 1)
        : Math.acos(2 * Math.random() - 1);

      const paletteRoll = Math.random();
      let color;
      if (paletteRoll < 0.45) {
        color = [56, 189, 248]; // bright cyan-blue
      } else if (paletteRoll < 0.8) {
        color = [37, 99, 235]; // vivid royal blue
      } else if (paletteRoll < 0.94) {
        color = [129, 140, 248]; // indigo-blue highlight
      } else {
        color = [216, 180, 254]; // subtle violet-pink spark
      }

      particles.push({
        theta,
        phi,
        speedTheta: (isRibbon ? 0.011 : 0.007) * (0.7 + Math.random() * 0.7),
        speedPhi: (Math.random() - 0.5) * 0.006,
        waveFreq: 2 + (i % 3),
        waveAmp: isRibbon ? 0.14 : 0.06,
        radiusScale: isHaloDust ? 1.08 + Math.random() * 0.18 : 0.94 + Math.random() * 0.12,
        dotSize: isRibbon ? 0.85 + Math.random() * 1.15 : 0.65 + Math.random() * 0.9,
        color,
        twinkleOffset: Math.random() * Math.PI * 2,
      });
    }

    let rafId = 0;
    let time = 0;

    function draw() {
      ctx.clearRect(0, 0, size, size);
      time += 0.022;

      // Project particles with 3D tilt + ribbon wave distortion
      const tiltX = Math.sin(time * 0.45) * 0.25 + 0.32;
      const cosTilt = Math.cos(tiltX);
      const sinTilt = Math.sin(tiltX);

      const projected = [];
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.theta += p.speedTheta;
        p.phi += Math.sin(time + p.twinkleOffset) * p.speedPhi;

        const ripple = Math.sin(p.theta * p.waveFreq + time * 1.6) * p.waveAmp;
        const r = baseRadius * p.radiusScale * (1 + ripple * 0.45);
        const effPhi = p.phi + ripple;

        const x0 = r * Math.sin(effPhi) * Math.cos(p.theta);
        const y0 = r * Math.cos(effPhi);
        const z0 = r * Math.sin(effPhi) * Math.sin(p.theta);

        // Apply gentle 3D tilt around X axis
        const y1 = y0 * cosTilt - z0 * sinTilt;
        const z1 = y0 * sinTilt + z0 * cosTilt;

        const depth = (z1 / (baseRadius * 1.2) + 1) * 0.5; // 0 (back) -> 1 (front)
        const sx = cx + x0;
        const sy = cy + y1;

        // Keep center crest clear while edges & front ribbon shimmer over it
        const distFromCenter = Math.hypot(x0, y1);
        const centerFade = distFromCenter < baseRadius * 0.48 && z1 > 0 ? 0.38 : 1;
        const twinkle = 0.65 + 0.35 * Math.sin(time * 2.4 + p.twinkleOffset);
        const alpha = Math.min(1, (0.22 + depth * 0.78) * twinkle * centerFade);

        projected.push({ sx, sy, z1, size: p.dotSize * (0.7 + depth * 0.65), color: p.color, alpha });
      }

      projected.sort((a, b) => a.z1 - b.z1);

      ctx.save();
      for (let i = 0; i < projected.length; i++) {
        const pt = projected[i];
        const [r, g, b] = pt.color;
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${pt.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, pt.size, 0, Math.PI * 2);
        ctx.fill();

        if (pt.alpha > 0.72 && pt.size > 1.35) {
          ctx.fillStyle = `rgba(224, 242, 254, ${(pt.alpha * 0.45).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy, pt.size * 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      rafId = requestAnimationFrame(draw);
    }

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [size]);

  return (
    <canvas
      ref={canvasRef}
      className="psg-site-fab-canvas"
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}
