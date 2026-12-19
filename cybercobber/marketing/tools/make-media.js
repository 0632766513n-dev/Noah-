// Renders the social media pack from the JSON scripts:
//   - 12 vertical videos (1080x1920 MP4) with on-screen text and read-along captions
//   - 6 carousels (1080x1350 PNG slides)
//   - profile picture and Facebook cover
// Usage: node tools/make-media.js            (from the marketing folder)
// Voiceover: drop v01.mp3 ... v12.mp3 into marketing/voiceover/ and run again;
// each video is then re-timed to its audio and the audio is mixed in.
'use strict';
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const OUT_V = path.join(ROOT, 'videos'), OUT_C = path.join(ROOT, 'carousels'), OUT_B = path.join(ROOT, 'brand-assets');
const TMP = path.join(ROOT, '.tmp');
const VO = path.join(ROOT, 'voiceover');
const LOGO = fs.readFileSync(path.join(ROOT, '..', 'public', 'icons', 'logo.svg'), 'utf8');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CSS = `
*{box-sizing:border-box;margin:0}
body{font-family:Inter,system-ui,sans-serif;color:#fff;background:#0c1b2e;overflow:hidden}
.frame{position:relative;width:100vw;height:100vh;padding:90px 80px;display:flex;flex-direction:column;
  background:radial-gradient(1400px 900px at 85% -5%,#24507f 0%,transparent 60%),radial-gradient(900px 700px at 0% 105%,#3a2f08 0%,transparent 55%),#0c1b2e}
.top{display:flex;align-items:center;justify-content:space-between}
.brand{display:flex;align-items:center;gap:20px;font-weight:800;font-size:46px}
.brand svg{width:76px;height:76px}.brand b{color:#ffc83d}
.badge{font-size:28px;font-weight:700;border:3px solid #6f86a3;color:#c9d6e6;border-radius:99px;padding:10px 24px}
.mid{flex:1;display:flex;flex-direction:column;justify-content:center;gap:36px}
.kicker{font-size:34px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#ffc83d}
.big{font-weight:900;line-height:1.05;letter-spacing:-.02em}
.card{background:#ffc83d;color:#0c1b2e;border-radius:36px;padding:48px 52px;font-weight:900;line-height:1.1;letter-spacing:-.01em;box-shadow:0 30px 80px rgba(0,0,0,.4)}
.cap{min-height:250px;font-size:50px;line-height:1.3;font-weight:600;color:#eef3f9;background:rgba(6,14,26,.72);border-radius:28px;padding:34px 40px;margin-bottom:150px}
.src{font-size:26px;color:#9fb0c5;margin-top:-8px}
.dots{display:flex;gap:12px}.dots i{width:16px;height:16px;border-radius:50%;background:#3b5676}.dots i.on{background:#ffc83d}
.body{font-size:52px;line-height:1.35;color:#dbe4ef;font-weight:500}
.foot{display:flex;justify-content:space-between;align-items:center;font-size:30px;color:#9fb0c5;font-weight:600}
`;
const page = (inner) => `<!doctype html><meta charset="utf-8"><style>${CSS}</style><div class="frame">${inner}</div>`;
const brand = `<div class="brand">${LOGO}<span>Cyber<b>Cobber</b></span></div>`;
const fit = (text, sizes) => { // pick a font size by text length
  const n = text.length;
  return n <= 22 ? sizes[0] : n <= 40 ? sizes[1] : sizes[2];
};

function chunk(text, maxWords = 9) {
  // Split into sentences, then into caption lines of at most maxWords words.
  const out = [];
  for (const sentence of text.match(/[^.!?]+[.!?]+|\S[^.!?]*$/g) || [text]) {
    const words = sentence.trim().split(/\s+/);
    const parts = Math.ceil(words.length / maxWords), per = Math.ceil(words.length / parts);
    for (let i = 0; i < words.length; i += per) out.push(words.slice(i, i + per).join(' '));
  }
  return out;
}
function audioSeconds(file) {
  return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim());
}

async function shot(pg, html, file) {
  await pg.setContent(html);
  await pg.screenshot(file.endsWith('.jpg') ? { path: file, type: 'jpeg', quality: 90 } : { path: file });
}

async function makeVideos(browser) {
  const scripts = JSON.parse(fs.readFileSync(path.join(ROOT, 'video-scripts.json'), 'utf8'));
  const pg = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  for (const s of scripts) {
    const dir = path.join(TMP, s.id); fs.mkdirSync(dir, { recursive: true });
    const overlays = s.onscreen.filter((o) => !/^AI presenter/i.test(o));
    const caps = chunk(s.voiceover);
    const words = caps.map((c) => c.split(/\s+/).length);
    const totalWords = words.reduce((a, b) => a + b, 0);
    const voFile = path.join(VO, `${s.id}.mp3`);
    const hasVo = fs.existsSync(voFile);
    const END = 3.5;
    const speech = hasVo ? audioSeconds(voFile) : totalWords / 2.6; // about 156 words a minute
    // Which overlay is on screen for each caption: the hook first, then overlays spread evenly.
    const hookCaps = Math.max(1, chunk(s.hook).length);
    const list = [];
    let t = 0;
    for (let i = 0; i < caps.length; i++) {
      const rest = caps.length - hookCaps;
      const idx = i < hookCaps ? -1 : Math.min(overlays.length - 1, Math.floor(((i - hookCaps) / Math.max(1, rest)) * overlays.length));
      const main = idx < 0
        ? `<div class="kicker">${esc(s.title)}</div><div class="big" style="font-size:${fit(s.hook, [128, 108, 90])}px">${esc(s.hook)}</div>`
        : `<div class="dots">${overlays.map((_, k) => `<i class="${k <= idx ? 'on' : ''}"></i>`).join('')}</div>
           <div class="card" style="font-size:${fit(overlays[idx], [112, 94, 78])}px">${esc(overlays[idx])}</div>
           ${s.source && s.source !== 'none' && /\d/.test(overlays[idx]) ? `<div class="src">Source: ${esc(s.source)}</div>` : ''}`;
      const file = path.join(dir, `f${String(i).padStart(2, '0')}.png`);
      await shot(pg, page(`<div class="top">${brand}<span class="badge">AI presenter: ${esc(s.presenter)}</span></div>
        <div class="mid">${main}</div><div class="cap">${esc(caps[i])}</div>`), file);
      const d = speech * (words[i] / totalWords);
      list.push({ file, d }); t += d;
    }
    const endFile = path.join(dir, 'end.png');
    await shot(pg, page(`<div class="top">${brand}<span class="badge">AI presenter: ${esc(s.presenter)}</span></div>
      <div class="mid" style="align-items:flex-start"><div class="kicker">Your mate in cyber safety</div>
      <div class="big" style="font-size:104px">${esc(/course/i.test(s.cta) ? 'The full course is in our bio' : 'Free 5-minute Security Check-up')}</div>
      <div class="card" style="font-size:72px">cybercobber.com</div>
      <div class="body">General education only. Report scams at scamwatch.gov.au</div></div><div class="cap" style="visibility:hidden"></div>`), endFile);
    list.push({ file: endFile, d: END });

    const concat = list.map((f) => `file '${f.file}'\nduration ${f.d.toFixed(3)}`).join('\n') + `\nfile '${endFile}'\n`;
    const listFile = path.join(dir, 'list.txt'); fs.writeFileSync(listFile, concat);
    const out = path.join(OUT_V, `${s.id}-${s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.mp4`);
    const args = ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile];
    if (hasVo) args.push('-i', voFile); else args.push('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo');
    args.push('-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-c:a', 'aac', '-b:a', '128k',
      '-t', (t + END).toFixed(2), '-movflags', '+faststart', out);
    execFileSync('ffmpeg', args);
    console.log(`${path.basename(out)}  ${(t + END).toFixed(1)}s  ${hasVo ? 'with voiceover' : 'silent (captions only)'}`);
  }
  await pg.close();
}

async function makeCarousels(browser) {
  const items = JSON.parse(fs.readFileSync(path.join(ROOT, 'carousels.json'), 'utf8'));
  const pg = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
  for (const c of items) {
    const dir = path.join(OUT_C, c.id); fs.mkdirSync(dir, { recursive: true });
    for (let i = 0; i < c.slides.length; i++) {
      const sl = c.slides[i], first = i === 0, last = i === c.slides.length - 1;
      await shot(pg, page(`<div class="top">${brand}<span class="badge">${i + 1} / ${c.slides.length}</span></div>
        <div class="mid">${first ? `<div class="kicker">Swipe to stay safe</div>` : ''}
          ${first || last ? `<div class="big" style="font-size:${fit(sl.headline, [120, 100, 84])}px">${esc(sl.headline)}</div>`
            : `<div class="card" style="font-size:${fit(sl.headline, [92, 80, 68])}px">${esc(sl.headline)}</div>`}
          <div class="body">${esc(sl.body)}</div>
          ${last ? `<div class="card" style="font-size:64px;align-self:flex-start">cybercobber.com</div>` : ''}</div>
        <div class="foot"><span>@cybercobber</span><span>${last ? 'Save and share with family' : 'Swipe →'}</span></div>`),
        path.join(dir, `${c.id}-slide-${i + 1}.jpg`));
    }
    console.log(`carousel ${c.id}: ${c.slides.length} slides`);
  }
  await pg.close();
}

async function makeBrand(browser) {
  let pg = await browser.newPage({ viewport: { width: 800, height: 800 } });
  await shot(pg, `<body style="margin:0;background:#0c1b2e;display:grid;place-items:center;height:100vh"><div style="width:620px">${LOGO.replace('rx="112"', 'rx="0"')}</div></body>`, path.join(OUT_B, 'profile-picture-800.png'));
  await pg.close();
  pg = await browser.newPage({ viewport: { width: 1640, height: 624 } });
  await shot(pg, page(`<div class="mid" style="padding-left:40px"><div class="brand" style="font-size:72px">${LOGO}<span>Cyber<b>Cobber</b></span></div>
    <div class="big" style="font-size:84px">Your mate in cyber safety.</div><div class="body" style="font-size:40px">Free 5-minute Security Check-up for Australians · cybercobber.com</div></div>`), path.join(OUT_B, 'facebook-cover-1640x624.png'));
  await pg.close();
}

(async () => {
  for (const d of [OUT_V, OUT_C, OUT_B, TMP]) fs.mkdirSync(d, { recursive: true });
  const browser = await chromium.launch();
  await makeBrand(browser);
  await makeCarousels(browser);
  if (!process.argv.includes("--no-videos")) await makeVideos(browser);
  await browser.close();
  fs.rmSync(TMP, { recursive: true, force: true });
})();
