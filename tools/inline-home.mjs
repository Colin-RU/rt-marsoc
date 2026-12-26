import {readFileSync, writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const path = name => new URL('../' + name, import.meta.url);
const read = name => readFileSync(path(name), 'utf8').replace(/\r\n/g, '\n');
const data = file => readFileSync(path('assets/home/' + file)).toString('base64');

// Keep the entire front page readable while secondary requests are pending.
// Anton heading subset, copyright 2020 The Anton Project Authors, assets/OFL-Anton.txt.
const css = read('style.css').trim()
  .replace(/font-family:Anton;src:url\(assets\/anton-latin\.woff2\)/,
    'font-family:Anton;src:url(data:font/woff2;base64,' + data('anton-heading.woff2') + ')');
const preview = '#scene{background-image:url(data:image/webp;base64,' + data('placeholder.webp') + ')}';
const html = read('index.html');
const marker = /<style id="home-css">[\s\S]*?<\/style>/;
if (!marker.test(html) || !css.includes('data:font/woff2')) throw Error('Missing inline style or heading font');
const result = html.replace(marker, () => '<style id="home-css">\n/* Anton © 2020 The Anton Project Authors · SIL OFL 1.1 · assets/OFL-Anton.txt */\n' + css + '\n' + preview + '\n</style>');
const bytes = gzipSync(result).length;
console.log('First response (gzip):',bytes,'bytes');
if (process.argv.includes('--check')) {
  if (result !== html) throw Error('Run node tools/inline-home.mjs after changing style.css');
} else if (result !== html) writeFileSync(path('index.html'),result);
