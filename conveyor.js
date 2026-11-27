const colors = [
  ['#9b4a31', '#b96144', '#f0ae8b'],
  ['#405f48', '#5e8167', '#a7c5a4'],
  ['#8c6224', '#b1843e', '#e6c27b']
];
const frameColors = ['#746859', '#a19685', '#c7bca9'];
const name = ['Owner', 'Shared', 'Fallback'];
const lanes = [-3.55, 0, 3.55];

export function makeConveyor(canvas, button) {
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches;
  let animation = 0;
  let w, h, scale;
  let online = [0, 0, 0];
  let connected = false;
  let parcels = [];

  function point([x, y, z]) {
    return [w * .5 + (x + y * .37) * scale, h * .52 + (y * .69 - x * .20 - z) * scale];
  }

  function shape(points, fill, width = 0) {
    ctx.beginPath();
    points.map(point).forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    if (width) {
      ctx.strokeStyle = fill;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.stroke();
    } else {
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
  }

  function box(x, y, z, dx, dy, dz, color) {
    const a = [x, y, z + dz], b = [x + dx, y, z + dz];
    const c = [x + dx, y + dy, z + dz], d = [x, y + dy, z + dz];
    shape([d, c, [x + dx, y + dy, z], [x, y + dy, z]], color[1]);
    shape([b, c, [x + dx, y + dy, z], [x + dx, y, z]], color[0]);
    shape([a, b, c, d], color[2]);
  }

  function label(text, pos, align = 'center') {
    const [x, y] = point(pos);
    ctx.font = w < 520 ? '600 12px Segoe UI, sans-serif' : '650 14px Segoe UI, sans-serif';
    ctx.textAlign = align;
    ctx.fillStyle = '#312e24';
    ctx.fillText(text, x, y);
  }

  function belt(x, y, length) {
    box(x, y - .48, 0, length, .96, .21, frameColors);
    for (let i = .24; i < length; i += .35) {
      shape([[x + i, y - .41, .22], [x + i, y + .41, .22]], '#857969', 1);
    }
    shape([[x, y + .46, .25], [x + length, y + .46, .25]], '#ebe1cd', 2);
    shape([[x, y - .46, .25], [x + length, y - .46, .25]], '#ebe1cd', 2);
  }

  function draw(now = performance.now()) {
    const pixelRatio = Math.min(devicePixelRatio, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    const width = Math.round(w * pixelRatio), height = Math.round(h * pixelRatio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width; canvas.height = height;
    }
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    scale = Math.min(w / 19, h / 11.7);

    shape([[-8,-4.8,-.3],[8,-4.8,-.3],[8,4.8,-.3],[-8,4.8,-.3]], '#e9dac3');
    for (let y = -4.5; y < 5; y++) {
      shape([[-8,y,-.29],[8,y,-.29]], '#f7eee0', 1);
    }
    for (let x = -8; x <= 8; x++) {
      shape([[x,-4.8,-.29],[x,4.8,-.29]], '#f7eee0', 1);
    }
    belt(-6, 0, 4.6);
    lanes.forEach((y, i) => {
      const color = colors[i];
      shape([[-1.6,0,.20],[-.4,0,.20],[1.2,y,.20],[2,y,.20]], '#a99b87', scale * .8);
      shape([[-1.6,0,.21],[-.4,0,.21],[1.2,y,.21],[2,y,.21]], '#e7ddc9', 1.5);
      belt(1.2, y, 4.8);
      box(5.2,y-.74,0,1.56,1.48,.27,frameColors);
      box(5.38,y-.57,.27,1.2,1.14,.89,color);
      box(5.62,y-.36,1.16,.71,.72,.26,color);
      box(5.65,y+.4,.72,.23,.18,.18,online[i] ? ['#3b5031','#64894d','#dbe9af'] : frameColors);
      label(name[i], [6.1, y, 1.72]);
    });

    box(-7.4,-.81,0,1.9,1.62,.28,frameColors);
    box(-7.23,-.65,.28,1.52,1.3,.8,['#6c4b38','#92705a','#d5af8d']);
    box(-6.96,-.42,1.08,.95,.84,.21,['#6c4b38','#92705a','#f4dfbd']);
    label('Coordinator', [-6.48,0,1.62]);

    if (!paused && connected) {
      parcels = parcels.filter(parcel => now - parcel.at < 1850);
      for (const { tier, at } of parcels) {
        const t = Math.min(1, Math.max(0, (now - at) / 1850));
        const x = -5.65 + t * 11.15;
        const y = lanes[tier - 1] * Math.min(1, Math.max(0, (x + .4) / 1.6));
        box(x,y-.18,.25,.47,.36,.34,colors[tier - 1]);
        shape([[x+.18,y-.16,.6],[x+.18,y+.16,.6]], '#f8efda', 2);
      }
    }
  }

  function tick(now) {
    draw(now);
    animation = parcels.length ? requestAnimationFrame(tick) : 0;
  }

  function updateMotion() {
    button.textContent = paused ? 'Resume motion' : 'Pause motion';
    button.setAttribute('aria-pressed', String(paused));
    if (paused) stop();
  }

  function stop() {
    cancelAnimationFrame(animation);
    animation = 0;
    parcels = [];
    draw();
  }

  button.addEventListener('click', () => { paused = !paused; updateMotion(); });
  reduced.addEventListener('change', event => { paused = event.matches; updateMotion(); });
  new ResizeObserver(() => draw()).observe(canvas);
  updateMotion();

  return {
    update(nodes, events) {
      connected = true;
      online = [1,2,3].map(tier => nodes.find(row => row.tier === tier)?.online ?? 0);
      if (!paused) {
        const assigned = events.filter(event => event.status === 'running' && event.tier >= 1 && event.tier <= 3);
        const now = performance.now();
        parcels.push(...assigned.slice(-12).map(({ tier }, index) => ({ tier, at: now + index * 60 })));
        parcels = parcels.slice(-16);
      }
      draw();
      if (parcels.length && !animation) animation = requestAnimationFrame(tick);
    },
    disconnect() { connected = false; online = [0,0,0]; stop(); }
  };
}
