(() => {
  'use strict';

  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (motionPreference.matches) return;

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return;
  canvas.className = 'fireworks-overlay';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);

  const colors = ['#ff4f87', '#35d6ff', '#ffd447', '#a879ff', '#72ef91', '#ff8752'];
  const rockets = [];
  const particles = [];
  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let animationFrame = 0;
  let launchTimer = 0;
  let lastFrame = 0;

  function resizeCanvas() {
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  }

  function launchFirework() {
    const side = Math.random() < 0.5 ? 'left' : 'right';
    const startX = width * (side === 'left' ? 0.035 + Math.random() * 0.19 : 0.775 + Math.random() * 0.19);
    const targetX = width * (side === 'left' ? 0.055 + Math.random() * 0.23 : 0.715 + Math.random() * 0.23);
    rockets.push({
      startX,
      startY: height + 8,
      endX: Math.max(12, Math.min(width - 12, targetX)),
      endY: height * (0.2 + Math.random() * 0.42),
      age: 0,
      duration: 650 + Math.random() * 350,
      previousX: startX,
      previousY: height + 8,
      trail: [],
      color: colors[Math.floor(Math.random() * colors.length)]
    });
  }

  function burst(x, y, color) {
    const count = 32 + Math.floor(Math.random() * 22);
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.22;
      const speed = 46 + Math.random() * 112;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        age: 0,
        lifetime: 850 + Math.random() * 650,
        size: 1.6 + Math.random() * 1.8,
        trail: [],
        color: Math.random() < 0.42 ? color : colors[Math.floor(Math.random() * colors.length)]
      });
    }
  }

  function scheduleLaunch(delay) {
    if (launchTimer || animationFrame || document.hidden || motionPreference.matches) return;
    launchTimer = window.setTimeout(() => {
      launchTimer = 0;
      launchFirework();
      lastFrame = 0;
      animationFrame = window.requestAnimationFrame(drawFrame);
    }, delay);
  }

  function drawFrame(timestamp) {
    if (document.hidden || motionPreference.matches) {
      animationFrame = 0;
      return;
    }
    const delta = lastFrame ? Math.min((timestamp - lastFrame) / 1000, 0.05) : 0;
    lastFrame = timestamp;
    context.clearRect(0, 0, width, height);

    for (let i = rockets.length - 1; i >= 0; i -= 1) {
      const rocket = rockets[i];
      rocket.age += delta * 1000;
      const progress = Math.min(rocket.age / rocket.duration, 1);
      const eased = 1 - (1 - progress) ** 2;
      const x = rocket.startX + (rocket.endX - rocket.startX) * eased;
      const y = rocket.startY + (rocket.endY - rocket.startY) * eased;
      rocket.trail.push({ x, y });
      if (rocket.trail.length > 8) rocket.trail.shift();
      for (let point = 1; point < rocket.trail.length; point += 1) {
        context.beginPath();
        context.moveTo(rocket.trail[point - 1].x, rocket.trail[point - 1].y);
        context.lineTo(rocket.trail[point].x, rocket.trail[point].y);
        context.strokeStyle = rocket.color;
        context.globalAlpha = (point / rocket.trail.length) * 0.9;
        context.lineWidth = 1 + (point / rocket.trail.length) * 1.2;
        context.shadowColor = rocket.color;
        context.shadowBlur = 9;
        context.stroke();
      }
      context.globalAlpha = 1;
      context.shadowBlur = 0;
      context.fillStyle = '#fffde9';
      context.beginPath();
      context.arc(x, y, 2, 0, Math.PI * 2);
      context.fill();
      rocket.previousX = x;
      rocket.previousY = y;

      if (progress >= 1) {
        burst(x, y, rocket.color);
        rockets.splice(i, 1);
      }
    }

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const particle = particles[i];
      particle.age += delta * 1000;
      if (particle.age >= particle.lifetime) {
        particles.splice(i, 1);
        continue;
      }
      particle.x += particle.vx * delta;
      particle.y += particle.vy * delta;
      particle.vy += 34 * delta;
      particle.trail.push({ x: particle.x, y: particle.y });
      if (particle.trail.length > 18) particle.trail.shift();
      const fade = 1 - particle.age / particle.lifetime;
      for (let point = 1; point < particle.trail.length; point += 1) {
        context.beginPath();
        context.moveTo(particle.trail[point - 1].x, particle.trail[point - 1].y);
        context.lineTo(particle.trail[point].x, particle.trail[point].y);
        context.strokeStyle = particle.color;
        context.globalAlpha = fade * (point / particle.trail.length) * 0.9;
        context.lineWidth = particle.size;
        context.shadowColor = particle.color;
        context.shadowBlur = 8;
        context.stroke();
      }
      context.globalAlpha = fade;
      context.fillStyle = particle.color;
      context.shadowColor = particle.color;
      context.shadowBlur = 11;
      context.beginPath();
      context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      context.fill();
      context.shadowBlur = 0;
    }
    context.globalAlpha = 1;
    if (rockets.length || particles.length) {
      animationFrame = window.requestAnimationFrame(drawFrame);
    } else {
      animationFrame = 0;
      scheduleLaunch(2900 + Math.random() * 2400);
    }
  }

  function startAnimation() {
    if (document.hidden || motionPreference.matches || animationFrame || launchTimer) return;
    lastFrame = 0;
    scheduleLaunch(900 + Math.random() * 1000);
  }

  function stopAnimation() {
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    if (launchTimer) window.clearTimeout(launchTimer);
    animationFrame = 0;
    launchTimer = 0;
    rockets.length = 0;
    particles.length = 0;
    context.clearRect(0, 0, width, height);
  }

  resizeCanvas();
  window.addEventListener('resize', resizeCanvas, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAnimation();
    else startAnimation();
  });
  motionPreference.addEventListener?.('change', () => {
    if (motionPreference.matches) stopAnimation();
    else startAnimation();
  });
  startAnimation();
})();
