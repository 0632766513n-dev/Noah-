// Landing page niceties (kept external so the strict Content-Security-Policy holds).
document.getElementById('year').textContent = new Date().getFullYear();
const bar = document.getElementById('demoBar');
if (bar) requestAnimationFrame(() => { bar.style.width = '54%'; bar.style.background = '#e0a400'; });
fetch('/api/config').then((r) => r.json()).then((c) => {
  const el = document.getElementById('priceLabel');
  if (el && c.price) el.textContent = c.price;
}).catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
