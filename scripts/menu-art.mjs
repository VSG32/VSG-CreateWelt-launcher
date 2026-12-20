import fs from 'node:fs';
import sharp from 'sharp';

const dir = new URL('../mods-src/vsg-menu/src/main/resources/assets/vsgmenu/textures/gui/', import.meta.url);
async function png(name, w, h, svg) {
  const data = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+svg+'</svg>');
  fs.writeFileSync(new URL(name+'.png', dir), await sharp(data).png().toBuffer());
}

// Custom cut-corner brass lettering on a deep, stepped metal extrusion.
const glyphs = {
  C: 'M2 0H7V2H2V9H7V11H2V10H1V9H0V2H1V1H2Z',
  R: 'M0 0H6V1H7V6H6V7H5V8H6V9H7V11H4.5V9.5H3.5V8H2V11H0ZM2 2V5.5H5V2Z',
  E: 'M0 0H7V2H2V4.5H6V6.5H2V9H7V11H0Z',
  A: 'M0 11V2H1V1H2V0H5V1H6V2H7V11H5V7H2V11ZM2 2.5V5H5V2.5Z',
  T: 'M0 0H7V2H4.5V11H2.5V2H0Z',
  W: 'M0 0H2V8H3V6H4V3H6V6H7V8H8V0H10V9H9V11H6.5V9.5H5.5V8H4.5V9.5H3.5V11H1V9H0Z',
  L: 'M0 0H2V9H7V11H0Z'
};
let cursor = 0;
const letters = [...'CREATEWELT'].map(ch => {
  const svg = '<path transform="translate('+cursor+' 0)" d="'+glyphs[ch]+'"/>';
  cursor += (ch === 'W' ? 10 : 7) + 1.1;
  return svg;
});
const gradient = (id, stops) => '<linearGradient id="'+id+'" x2="0" y2="1">'+stops.map(([offset,color])=>'<stop offset="'+offset+'" stop-color="'+color+'"/>').join('')+'</linearGradient>';
await png('wordmark', 1024, 192, `
  <defs>
    ${gradient('ivory',[[0,'#fffdf2'],[.53,'#fff0c8'],[.54,'#f1d7a2'],[1,'#e3bc81']])}
    ${gradient('brass',[[0,'#fff29a'],[.53,'#ffc251'],[.54,'#f6a52e'],[1,'#ed7825']])}
    <g fill-rule="evenodd" id="word">${letters.join('')}</g>
  </defs>
  <g transform="translate(14 12) scale(12)" fill-rule="evenodd" stroke-linejoin="miter">
    <use href="#word" y="1.85" fill="#14100d" stroke="#101016" stroke-width="1.7"/>
    <use href="#word" y="1.25" fill="#7b4026" stroke="#512a21" stroke-width=".65"/>
    <use href="#word" y=".65" fill="#a46636" stroke="#a97045" stroke-width=".24"/>
    <use href="#word" fill="#ffeed2" stroke="#271e19" stroke-width=".45"/>
    <g fill="url(#ivory)" stroke="#fff9d6" stroke-width=".12">${letters.slice(0,6).join('')}</g>
    <g fill="url(#brass)" stroke="#ffe59a" stroke-width=".12">${letters.slice(6).join('')}</g>
  </g>`);

// Icons share a 24 px grid. Keep the silhouettes distinct at GUI scale 1.
const icons = [
  '<path fill="currentColor" d="M6 3L21 12L6 21Z"/>',
  '<path d="M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10"/>',
  '<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/>',
  '<path d="M3 6h5m5 0h8M3 12h11m5 0h2M3 18h3m5 0h10"/><circle cx="10.5" cy="6" r="2.5"/><circle cx="16.5" cy="12" r="2.5"/><circle cx="8.5" cy="18" r="2.5"/>',
  '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
  '<path d="M12 2v10 M6 5a9 9 0 1 0 12 0"/>',
  '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  '<path d="M4 21v-3q0-4 8-4t8 4v3z"/><circle cx="12" cy="7" r="4.5"/>',
  '<g fill="currentColor">'+Array.from({length:8},(_,i)=>'<path transform="rotate('+45*i+' 12 12)" d="M10 1h4v4h-4z"/>').join('')+'</g><circle cx="12" cy="12" r="7.5" stroke-width="4"/><circle cx="12" cy="12" r="2"/>'
];
await png('symbols', icons.length * 96, 96, icons.map((body,i) =>
  '<g transform="translate('+i*96+' 0) scale(4)" stroke="white" color="white" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">'+body+'</g>').join(''));
await png('shade', 1024, 4, `<defs><linearGradient id="tint">
  <stop stop-color="#08161e" stop-opacity=".99"/>
  <stop offset=".27" stop-color="#0a1820" stop-opacity=".92"/>
  <stop offset=".48" stop-color="#0b1720" stop-opacity=".65"/>
  <stop offset=".74" stop-color="#10121b" stop-opacity=".08"/>
  <stop offset="1" stop-color="#120c12" stop-opacity=".04"/>
</linearGradient></defs><rect width="1024" height="4" fill="url(#tint)"/>`);
