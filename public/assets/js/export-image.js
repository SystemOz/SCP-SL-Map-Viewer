// Convierte los mapas SVG visibles en un único PNG con los mismos colores que en pantalla.
const COPY = ['filter', 'opacity', 'fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'paint-order', 'font-family', 'font-weight', 'text-anchor', 'letter-spacing', 'image-rendering', 'display'];

async function toDataUrl(url) {
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function svgToImage(svg, scale) {
  const clone = svg.cloneNode(true);
  const from = svg.querySelectorAll('*'), to = clone.querySelectorAll('*');
  const textures = new Map();
  for (let i = 0; i < from.length; i += 1) {
    if (from[i].tagName === 'title') continue;
    const style = getComputedStyle(from[i]);
    for (const prop of COPY) to[i].style.setProperty(prop, style.getPropertyValue(prop));
    if (from[i].tagName === 'image') {
      const href = from[i].getAttribute('href');
      if (!textures.has(href)) textures.set(href, toDataUrl(href));
      to[i].setAttribute('href', await textures.get(href));
    }
  }
  const { width, height } = svg.viewBox.baseVal;
  clone.setAttribute('width', width * scale);
  clone.setAttribute('height', height * scale);
  const image = new Image();
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
  image.src = url;
  await image.decode();
  return { image, width: width * scale, height: height * scale, url };
}

export async function exportPng(svgs, { title, subtitle, filename }) {
  const parts = [];
  for (const svg of svgs) parts.push(await svgToImage(svg, 2));
  const gap = 40, head = 130;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1100, parts.reduce((sum, p) => sum + p.width, 0) + gap * (parts.length + 1));
  canvas.height = Math.max(...parts.map(p => p.height)) + head + gap;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#080d12';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#f1f5f8';
  ctx.font = '800 44px "JetBrains Mono", Consolas, monospace';
  ctx.fillText(title, gap, 66);
  ctx.fillStyle = '#8fa6b8';
  ctx.font = '600 24px Inter, system-ui, sans-serif';
  ctx.fillText(subtitle, gap, 106);
  const total = parts.reduce((sum, p) => sum + p.width, 0);
  const space = (canvas.width - total) / (parts.length + 1);
  let x = space;
  for (const part of parts) {
    ctx.drawImage(part.image, x, head + (canvas.height - head - gap - part.height) / 2, part.width, part.height);
    x += part.width + space;
    URL.revokeObjectURL(part.url);
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
