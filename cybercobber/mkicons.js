// Renders PNG app icons from the SVG logo. Run once: node mkicons.js
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const svg = fs.readFileSync('public/icons/logo.svg', 'utf8');
  const b = await chromium.launch();
  for (const [name, size, pad] of [['icon-192', 192, 0], ['icon-512', 512, 0], ['icon-maskable-512', 512, 60], ['apple-touch-icon', 180, 0]]) {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    const inner = pad ? svg.replace('rx="112"', 'rx="0"') : svg;
    await p.setContent(`<body style="margin:0;background:#0c1b2e;display:grid;place-items:center;height:100vh"><div style="width:${size - pad * 2}px;height:${size - pad * 2}px">${inner}</div></body>`);
    await p.screenshot({ path: `public/icons/${name}.png`, omitBackground: !pad && name !== 'apple-touch-icon' });
    await p.close();
  }
  await b.close();
})();
