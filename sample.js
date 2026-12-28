function createSample() {
  const canvas = document.createElement('canvas');
  canvas.width = 1152;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height, horizon = 344, vanishing = 625;
  let seed = 7123;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function polygon(color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fill();
  }
  function gradient(y1, y2, top, bottom) {
    const fill = ctx.createLinearGradient(0, y1, 0, y2);
    fill.addColorStop(0, top);
    fill.addColorStop(1, bottom);
    return fill;
  }
  ctx.fillStyle = gradient(0, h, '#9ca8a4', '#b4b9aa');
  ctx.fillRect(0, 0, w, h);
  polygon(gradient(horizon, h, '#a3ad9f', '#616e56'),
    [[0, horizon], [w, horizon], [w, h], [0, h]]);
  for (let i = 0; i < 2000; i++) {
    const y = horizon + (h - horizon) * random();
    const x = random() * w;
    ctx.fillStyle = random() > .53 ? '#d2c9a02e' : '#3e4a342b';
    ctx.fillRect(x, y, 1 + 7 * (y - horizon) / h, 1);
  }
  for (let i = 0; i < 78; i++) {
    const left = i % 2 === 0;
    const d = (i + 1) / 78;
    const x = vanishing + (left ? -1 : 1) * (42 + d * 650 + random() * 120);
    const y = horizon + 200 * d;
    const height = 9 + d * (140 + random() * 180);
    ctx.strokeStyle = '#455347';
    ctx.lineWidth = 1 + d * 7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + height * .05, y - height);
    ctx.stroke();
    for (let j = 0; j < 15; j++) {
      const branch = j / 15;
      const yy = y - height * (.18 + .8 * branch);
      ctx.fillStyle = ['#52614d', '#5c6b55', '#61715e', '#4c5a4d'][j % 4];
      const radius = height * (.06 + .19 * (1 - branch)) * (.8 + .3 * random());
      ctx.beginPath();
      ctx.ellipse(x + height * .05 * branch, yy, radius, radius * .43, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  polygon(gradient(horizon, h, '#929994', '#4b5455'),
    [[vanishing - 15, horizon], [vanishing + 14, horizon], [w + 95, h], [-83, h]]);
  polygon(gradient(horizon, h, '#c1c4b7', '#b8bcad'),
    [[vanishing - 14, horizon + 1], [vanishing - 11, horizon + 1], [16, h], [-2, h]]);
  polygon(gradient(horizon, h, '#c1c4b7', '#b8bcad'),
    [[vanishing + 10, horizon + 1], [vanishing + 13, horizon + 1], [w + 20, h], [w + 4, h]]);
  for (const start of [.047, .078, .123, .19, .29, .45, .69, .98]) {
    const end = Math.min(1, start * 1.23);
    const x = d => vanishing - d * 43;
    const y = d => horizon + d * (h - horizon);
    polygon('#ddd8a7', [[x(start) - start * 8, y(start)], [x(start) + start * 8, y(start)],
      [x(end) + end * 8, y(end)], [x(end) - end * 8, y(end)]]);
  }
  polygon('#555956', [[670, 385], [679, 369], [701, 369], [709, 385], [708, 398], [670, 398]]);
  polygon('#687679', [[678, 382], [682, 372], [699, 372], [704, 382]]);
  ctx.fillStyle = '#ac5743';
  ctx.fillRect(672, 386, 8, 3);
  ctx.fillRect(699, 386, 8, 3);
  for (let i = 0; i < 5; i++) {
    const d = .15 + i * i * .044;
    const x = vanishing + 515 * d, y = horizon + 300 * d;
    ctx.fillStyle = '#d5d3bf';
    ctx.fillRect(x, y - 37 * d, 6 * d + 1, 36 * d);
    ctx.fillStyle = '#a36148';
    ctx.fillRect(x, y - 33 * d, 6 * d + 1, 6 * d + 1);
  }
  const veil = ctx.createRadialGradient(vanishing, horizon, 24, vanishing, horizon, w * .68);
  veil.addColorStop(0, '#c6cec6ed');
  veil.addColorStop(.34, '#bfcac1ae');
  veil.addColorStop(1, '#b1beb75e');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (random() - .5) * 2.2;
    pixels.data[i] += grain;
    pixels.data[i + 1] += grain;
    pixels.data[i + 2] += grain;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}
