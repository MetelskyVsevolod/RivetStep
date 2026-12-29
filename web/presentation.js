// Optional Canvas/Web Audio adapter. No simulation state or wall clock reads.
const Rivet = (() => {
  function tween(start, end, elapsed, duration) {
    const u = duration <= 0 ? 1 : Math.min(1, Math.max(0, elapsed / duration));
    return start + (end - start) * u * u * (3 - 2 * u);
  }

  // Keyframes are [millisecond, value] pairs. Sample in either direction.
  function timeline(keys, time, loop = false) {
    const end = keys.at(-1)[0];
    if (loop && end > 0) time = ((time % end) + end) % end;
    for (let i = 1; i < keys.length; i++) {
      const [a, from] = keys[i-1], [b, to] = keys[i];
      if (time <= b) return tween(from, to, time-a, b-a);
    }
    return keys.at(-1)[1];
  }

  function sprite(ctx, sheet, w, h, index, x, y) {
    const columns = Math.floor(sheet.width / w);
    if (!Number.isInteger(index) || index < 0 || !(w > 0 && h > 0) ||
        index >= columns * Math.floor(sheet.height / h)) throw RangeError('sprite frame');
    ctx.drawImage(sheet, index % columns * w, Math.floor(index / columns) * h, w, h, x, y, w, h);
  }

  // Convex bipyramid, orthographic camera facing -Z. Cache both detail levels.
  function crystal(sides) {
    const faces = [];
    for (let i = 0; i < sides; i++) {
      const a = i * 2 * Math.PI / sides, b = (i + 1) * 2 * Math.PI / sides;
      faces.push([Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)]);
    }
    return faces;
  }
  const coarse = crystal(4), fine = crystal(12);
  function drawCrystal(ctx, x, y, radius, angle, pixelScale, palette) {
    if (radius <= 0 || x + radius < 0 || x - radius > ctx.canvas.width ||
        y + radius * 1.5 < 0 || y - radius * 1.5 > ctx.canvas.height) return 0;
    const faces = radius * pixelScale < 10 ? coarse : fine;
    const c = Math.cos(angle), s = Math.sin(angle);
    let triangles = 0;
    for (const [ax, az, bx, bz] of faces) {
      const left = ax * c - az * s, right = bx * c - bz * s;
      if (left <= right) continue; // back face
      const ya = y + radius * .26 * (ax * s + az * c);
      const yb = y + radius * .26 * (bx * s + bz * c);
      const shade = Math.min(2, Math.floor((2 + left + right) * .75));
      for (const sign of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + radius * left, ya);
        ctx.lineTo(x + radius * right, yb);
        ctx.lineTo(x, y + sign * radius * 1.5);
        ctx.fillStyle = palette[shade + (sign > 0 ? 1 : 0)];
        ctx.fill();
        triangles++;
      }
    }
    return triangles;
  }

  // Bounded, reproducible particle bursts sampled by elapsed milliseconds.
  class Sparks {
    constructor() { this.events = []; }
    burst(x, y, color, time, {count=12, gravity=20, lifetime=420} = {}) {
      if (![count, gravity, lifetime].every(Number.isFinite) || lifetime <= 0) throw RangeError('burst');
      count = Math.min(64, Math.max(0, Math.floor(count)));
      if (this.events.length >= 8) this.events.shift();
      this.events.push({x, y, color, time, count, gravity, lifetime});
    }
    draw(ctx, now) {
      for (let i = this.events.length - 1; i >= 0; i--) {
        const e = this.events[i], u = (now - e.time) / e.lifetime;
        if (u >= 1) { this.events.splice(i, 1); continue; }
        if (u < 0) continue;
        ctx.fillStyle = e.color;
        for (let k = 0; k < e.count; k++) {
          const a = k * 2.4, r = (18 + (k % 12) * 2) * u, size = 3 * (1 - u);
          ctx.fillRect(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r + e.gravity*u*u, size, size);
        }
      }
    }
  }

  class Sound {
    constructor() { this.enabled = false; this.voices = new Set(); this.levels = {master:1, fx:1, ui:1}; }
    mix(bus, level) {
      if (!Object.hasOwn(this.levels, bus) || !Number.isFinite(level)) throw RangeError('mix');
      this.levels[bus] = Math.max(0, Math.min(1, level));
      if (this.buses) this.buses[bus].gain.setTargetAtTime(this.levels[bus], this.ctx.currentTime, .01); }
    enable(on) {
      this.enabled = false;
      for (const voice of this.voices) voice.stop();
      this.voices.clear();
      if (!on || !globalThis.AudioContext) return false;
      try {
        this.ctx ??= new AudioContext();
        if (!this.buses) {
          this.buses = {};
          for (const bus of Object.keys(this.levels)) {
            const node = this.buses[bus] = this.ctx.createGain();
            node.gain.value = this.levels[bus];
            node.connect(bus === 'master' ? this.ctx.destination : this.buses.master);
          }
        }
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        this.enabled = true;
      } catch { return false; }
      return true;
    }
    play(from, to, seconds, wave = 'sine', bus = 'fx') {
      if (bus !== 'ui' && bus !== 'fx') throw RangeError('bus');
      if (!this.enabled || this.voices.size >= 8) return;
      const ctx = this.ctx, start = ctx.currentTime, end = start + seconds;
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(from, start);
      osc.frequency.exponentialRampToValueAtTime(to, end);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(.07, start + .004);
      gain.gain.exponentialRampToValueAtTime(.0001, end);
      osc.connect(gain).connect(this.buses[bus]);
      this.voices.add(osc);
      osc.onended = () => this.voices.delete(osc);
      osc.start(start);
      osc.stop(end);
    }
  }
  return {timeline, sprite, tween, drawCrystal, Sparks, Sound};
})();
if (typeof module !== 'undefined') module.exports = Rivet;
