// Sparks: one full-page canvas, drawn only while something is flying. Each burst throws streaks
// (lines along their own velocity, so fast ones read as motion) and a few chunky diamonds.
// It runs on requestAnimationFrame, so the recorder's fake clock steps it like everything else.

export function createSparks(canvas) {
  const ctx = canvas.getContext("2d");
  let parts = [];
  let raf = 0;
  let last = 0;
  let dpr = 1;

  const resize = () => {
    dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
  };
  resize();
  window.addEventListener("resize", resize);

  function frame(t) {
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
    last = t;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter((p) => (p.age += dt) < p.life);
    for (const p of parts) {
      p.vx *= Math.pow(p.drag, dt);
      p.vy = p.vy * Math.pow(p.drag, dt) + p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const k = 1 - p.age / p.life; // 1 → 0 over its life
      const a = Math.min(1, k * 1.6);
      ctx.globalAlpha = a;
      if (p.kind === "streak") {
        ctx.strokeStyle = p.c;
        ctx.lineWidth = p.size * (0.4 + 0.6 * k);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
        ctx.stroke();
      } else {
        const r = p.size * 1.3 * (0.3 + 0.7 * k);
        p.rot += p.spin * dt;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.62, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.62, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    if (parts.length) raf = requestAnimationFrame(frame);
    else { raf = 0; last = 0; }
  }

  return {
    // x, y in page px. dir/spread in radians (dir -PI/2 is straight up). colors: picked at random.
    burst({ x, y, n, colors, speed, gravity, life, size, dir = -Math.PI / 2, spread = Math.PI * 2, diamonds = 0.25 }) {
      for (let i = 0; i < n; i++) {
        const ang = dir + (Math.random() - 0.5) * spread;
        const sp = speed * (0.35 + Math.random() * 0.85);
        parts.push({
          kind: Math.random() < diamonds ? "diamond" : "streak",
          x, y,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp,
          g: gravity,
          drag: 0.12,
          life: life * (0.55 + Math.random() * 0.6),
          age: 0,
          size: size * (0.6 + Math.random() * 0.8),
          c: colors[(Math.random() * colors.length) | 0],
          rot: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 18,
        });
      }
      if (!raf) raf = requestAnimationFrame(frame);
    },
    clear() { parts = []; },
  };
}
