const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const indexCss = read('web/index.css');
const playerCss = read('web/player.css');
const componentsCss = read('web/components.css');
const indexHtml = read('web/index.html');
const playerHtml = read('web/player.html');

for (const [name, css] of [['landing', indexCss], ['player', playerCss]]) {
  assert.match(css, /@media\s*\(min-width:\s*768px\)\s*and\s*\(max-width:\s*1024px\)/,
    name + ' must define the tablet breakpoint');
  assert.match(css, /@media\s*\(max-width:\s*767\.98px\)/,
    name + ' must define the mobile breakpoint');
  assert.doesNotMatch(css, /overflow-x\s*:\s*hidden/i,
    name + ' must not conceal horizontal overflow');
}
assert.match(playerCss, /aspect-ratio:\s*16\s*\/\s*9/,
  'mobile video must preserve 16:9');
assert.match(playerCss, /100dvh/, 'player must use dynamic viewport units');
assert.match(playerCss, /env\(safe-area-inset-bottom\)/,
  'player chat and controls must respect the bottom safe area');
assert.match(componentsCss, /\.chat-send[\s\S]*?min-height:\s*44px/,
  'shared chat send control must be touch-sized');
assert.match(componentsCss, /\.track-select select[\s\S]*?min-height:\s*44px/,
  'track selectors must be touch-sized');
for (const [name, html] of [['landing', indexHtml], ['player', playerHtml]]) {
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /interactive-widget=resizes-content/);
}
assert.match(playerCss, /\.player-icon-button\s*\{[^}]*min-height:\s*44px/,
  'player controls must be touch-sized');
console.log('Responsive layout checks passed.');
