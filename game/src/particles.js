// particles.js — lantern sparks, pickup bursts and the gate's drifting motes.

export class ParticleField {
  constructor() {
    this.particles = [];
  }

  burst(x, y, colour, count, speed) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = (0.4 + Math.random() * 0.9) * (speed || 1.6);
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - 0.5,
        life: 0.55 + Math.random() * 0.55,
        age: 0,
        size: 0.05 + Math.random() * 0.08,
        colour,
      });
    }
  }

  // A slow fountain of motes above the exit gate so it reads from afar.
  gateMotes(x, y, dt) {
    if (Math.random() < dt * 14) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 0.7,
        y: y + 0.35,
        vx: (Math.random() - 0.5) * 0.25,
        vy: -0.55 - Math.random() * 0.5,
        life: 1.4 + Math.random(),
        age: 0,
        size: 0.045 + Math.random() * 0.06,
        colour: '#ffe9a8',
      });
    }
  }

  lanternSparks(x, y, dt, sprinting) {
    if (Math.random() < dt * (sprinting ? 26 : 9)) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 0.24,
        y: y - 0.08,
        vx: (Math.random() - 0.5) * 0.35,
        vy: -0.7 - Math.random() * 0.6,
        life: 0.5 + Math.random() * 0.5,
        age: 0,
        size: 0.035 + Math.random() * 0.05,
        colour: '#ffcf7d',
      });
    }
  }

  update(dt) {
    for (const p of this.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy = p.vy * 0.92 - 0.35 * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
  }

  draw(ctx, worldToScreen, tilePx) {
    for (const p of this.particles) {
      const fade = 1 - p.age / p.life;
      const s = worldToScreen(p.x, p.y);
      ctx.globalAlpha = Math.max(0, fade) * 0.95;
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(1.2, p.size * tilePx), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  clear() {
    this.particles = [];
  }
}
