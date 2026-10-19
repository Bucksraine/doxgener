// Адрес сервера, к которому подключается собранная программа. Задаётся при сборке:
//   DOXGENER_URL=https://app.doxgener.ru pnpm dist:win
// Без переменной — локальный сервер разработки.
const fs = require('node:fs');
const path = require('node:path');

const appUrl = process.env.DOXGENER_URL || 'http://127.0.0.1:5173';
new URL(appUrl); // упадёт на опечатке в адресе
fs.writeFileSync(path.join(__dirname, '..', 'config.json'), JSON.stringify({ appUrl }, null, 2));
console.log(`config.json: ${appUrl}`);
