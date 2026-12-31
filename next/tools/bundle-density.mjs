// Puts the files of each what-if map of a built copy into one: node next/tools/bundle-density.mjs <folder made by next/build.mjs>
// data-*/d30/{map.z,far.z,b/*.z} becomes data-*/d30.z, which src/density.js reads. A host that limits how many files a page may have then has room for every share.
import fs from 'node:fs'; import path from 'node:path';
const site = process.argv[2], data = path.join(site, fs.readdirSync(site).find(f => f.startsWith('data-')));
for (const d of fs.readdirSync(data).filter(f => /^d\d+$/.test(f) && fs.statSync(path.join(data, f)).isDirectory())) {
  const dir = path.join(data, d), names = fs.readdirSync(dir, { recursive: true }).map(f => f.replaceAll('\\', '/')).filter(f => fs.statSync(path.join(dir, f)).isFile()).sort(), files = {}, parts = []; let at = 0;
  for (const f of names) { const b = fs.readFileSync(path.join(dir, f)); files[f] = [at, b.length]; at += b.length; parts.push(b); }
  const head = Buffer.from(JSON.stringify(files)), n = Buffer.alloc(8); n.write('DNS1', 0, 'latin1'); n.writeUInt32LE(head.length, 4);
  fs.writeFileSync(path.join(data, d + '.z'), Buffer.concat([n, head, ...parts])); fs.rmSync(dir, { recursive: true }); console.log(d + '.z', names.length, 'files', ((at + head.length + 8) / 1e6).toFixed(2), 'MB');
}
// Some company web filters cut off files that end in .z: the built copy keeps them as .dat, and src/net.js asks for those.
let renamed = 0; for (const f of fs.readdirSync(data, { recursive: true })) if (String(f).endsWith('.z')) { const a = path.join(data, String(f)); fs.renameSync(a, a.slice(0, -2) + '.dat'); renamed++; } console.log(renamed, 'files renamed to .dat');
