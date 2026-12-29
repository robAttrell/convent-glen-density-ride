// test only: several pictures and menu pages in one run
import { open } from './open.mjs'; import fs from 'node:fs';
const dir = process.argv[2], steps = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')); fs.mkdirSync(dir, { recursive: true });
const { page, errors, close } = await open({ size: [1100, 650], query: process.argv[4] || '' });
await page.evaluate(() => { LDN.ui.saved.time = 'noon'; LDN.ui.saved.rain = 0; LDN.ui.saved.season = 'summer'; LDN.A.weather(); });
for (const [k, v, w] of steps) { if (k === 'size') { await page.setViewportSize({ width: v[0], height: v[1] }); } else if (k === 'js') { try { console.log(v.slice(0, 50), JSON.stringify(await page.evaluate(v))?.slice(0, 400)); } catch (e) { console.log('JS FAILED', v.slice(0, 60), String(e).slice(0, 300)); } } else { await page.evaluate(() => new Promise(r => setTimeout(r, 1000 * 1)), 0); await new Promise(r => setTimeout(r, (w || 3) * 1000)); await page.screenshot({ path: `${dir}/${v}.jpg`, type: 'jpeg', quality: 80 }); } }
for (const e of [...new Set(errors)].slice(0, 8)) console.log('ERROR', e.slice(0, 500)); console.log(errors.length, 'errors'); await close(); process.exit(0);
