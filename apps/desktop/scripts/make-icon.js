// Иконка программы из фирменного знака (apps/web/public/favicon.svg) → build/icon.png 512×512.
// electron-builder сам сделает из неё .ico для Windows и .icns для macOS.
const fs = require('node:fs');
const path = require('node:path');
const { Resvg } = require('@resvg/resvg-js');

const svg = fs.readFileSync(path.join(__dirname, '..', '..', 'web', 'public', 'favicon.svg'), 'utf8');
const png = new Resvg(svg, { fitTo: { mode: 'width', value: 512 } }).render().asPng();
fs.mkdirSync(path.join(__dirname, '..', 'build'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'build', 'icon.png'), png);
console.log('build/icon.png готов');
