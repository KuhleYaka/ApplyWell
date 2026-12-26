// Builds the web version into site/: the same screens as app/App.html, with web/local.js behind them.
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs';
const here = new URL('.', import.meta.url), at = p => new URL(p, here), site = at('../site/');
rmSync(site, { recursive: true, force: true }); mkdirSync(site); cpSync(at('fonts'), new URL('fonts', site), { recursive: true });
let html = readFileSync(at('../app/App.html'), 'utf8');
const must = (a, b) => { if (!html.includes(a)) throw new Error('Not found: ' + a); html = html.replace(a, () => b); };
const js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
html = html.slice(0, html.indexOf('<script>')) + '<script src="local.js"></script>\n<script src="app.js"></script>\n</body>\n</html>\n';
const font = (f, file, w) => `@font-face{font-family:"${f}";font-weight:${w};font-display:swap;src:url(fonts/${file}-${w}.woff2) format("woff2")}`;
// connect-src 'self': the browser itself stops this page from sending data anywhere else.
must('<meta charset="utf-8">', `<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; manifest-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'self'">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#14284b">
<meta name="apple-mobile-web-app-title" content="ApplyWell">
<meta name="robots" content="noindex">
<title>ApplyWell</title>
<link rel="manifest" href="manifest.json">
<link rel="apple-touch-icon" href="icon.png">
<link rel="icon" href="icon.png">`);
html = html.replace(/<link href="https:\/\/fonts[^>]*>/, () => '<style>' + [400, 600].map(w => font('Source Sans 3', 'source-sans-3', w) + font('Source Serif 4', 'source-serif-4', w)).join('') + '</style>');
if (/googleapis/.test(html)) throw new Error('Outside font left in');
writeFileSync(new URL('index.html', site), html); writeFileSync(new URL('app.js', site), js);
cpSync(at('local.js'), new URL('local.js', site)); cpSync(at('icon.png'), new URL('icon.png', site));
writeFileSync(new URL('manifest.json', site), JSON.stringify({ name: 'ApplyWell', short_name: 'ApplyWell', start_url: '.', display: 'standalone', background_color: '#ffffff', theme_color: '#14284b', icons: [{ src: 'icon.png', sizes: '512x512', type: 'image/png' }] }));

// Jobs: the starting list, plus new posts from the public page. If that page refuses, the starting list is used alone.
const jobs = JSON.parse(readFileSync(at('jobs.json'), 'utf8')), seen = new Set(jobs.flatMap(j => [j.link, j.also]))   // also: the same post under another address;
if (process.argv.includes('--fetch')) try {
  const r = await fetch('https://lawtutorsa.co.za/job-category/candidate-attorney/', { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('answered ' + r.status);
  const page = (await r.text()).slice(0, 2e6); let n = 0;
  for (const [, link, slug] of page.matchAll(/href\s*=\s*["'](https:\/\/lawtutorsa\.co\.za\/job\/([a-z0-9-]{3,150}))\/?["']/gi)) {
    if (seen.has(link + '/') || !/candidate|article|clerk/.test(slug)) continue;
    seen.add(link + '/'); n++; const name = slug.replace(/-/g, ' ');
    jobs.push({ firm: 'See advert', role: name[0].toUpperCase() + name.slice(1), link: link + '/', note: 'New on Law Tutor SA.' });
  }
  console.log('New posts found:', n);
} catch (e) { console.log('::warning::Job page not read: ' + e.message); }
writeFileSync(new URL('jobs.json', site), JSON.stringify(jobs)); console.log('Built with', jobs.length, 'jobs');
