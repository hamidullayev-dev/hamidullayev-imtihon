const API = 'https://countries-api-steel-theta.vercel.app/api/countries';
const $ = (id) => document.getElementById(id);


const root = document.documentElement;

function showThemeText() {
  $('themeText').textContent = root.dataset.theme === 'dark' ? 'Light Mode' : 'Dark Mode';
}
$('themeBtn').addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch (e) {}
  showThemeText();
});
showThemeText();

/* ---------- Yordamchi funksiyalar ---------- */
const esc = (v) => String(v).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Massiv, obyekt yoki matnni bitta matnga aylantiradi
function text(v) {
  if (v === undefined || v === null || v === '') return '—';
  if (Array.isArray(v)) return v.length ? v.map(text).join(', ') : '—';
  if (typeof v === 'object') {
    return v.name ? text(v.name) : text(Object.values(v));
  }
  return String(v);
}

// API javobi massiv yoki { data: ... } ko'rinishida bo'lishi mumkin
const unwrap = (json) => json?.data ?? json?.countries ?? json?.results ?? json?.country ?? json;

// Turli formatdagi mamlakat obyektini bir xil ko'rinishga keltiradi
function normalize(c) {
  const name = c.name?.common ?? c.name;
  const native = c.name?.nativeName ? Object.values(c.name.nativeName)[0]?.common : c.nativeName;
  return {
    code: c.cca3 ?? c.alpha3Code ?? c.code ?? c.cca2 ?? c.alpha2Code,
    name: text(name),
    native: text(native),
    flag: c.flags?.svg ?? c.flags?.png ?? (typeof c.flag === 'string' && c.flag.startsWith('http') ? c.flag : c.flagUrl) ?? '',
    population: typeof c.population === 'number' ? c.population.toLocaleString('en-US') : text(c.population),
    region: text(c.region),
    subregion: text(c.subregion ?? c.subRegion),
    capital: text(c.capital),
    tld: text(c.tld ?? c.topLevelDomain),
    currencies: text(c.currencies ?? c.currency),
    languages: text(c.languages),
    borders: c.borders ?? [],
  };
}

async function getJSON(url, signal) {
  const res = await fetch(url, { signal });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return unwrap(await res.json());
}

const line = (label, value) => `<p><b>${label}:</b> ${esc(value)}</p>`;

/* ---------- Ro'yxat: search va region fetch orqali ---------- */
let listRequest;
let timer;

async function loadList() {
  listRequest?.abort(); // eski so'rov yangisining ustiga yozib yubormasin
  listRequest = new AbortController();

  const params = new URLSearchParams();
  const name = $('search').value.trim();
  const region = $('region').value;
  if (name) params.set('name', name);
  if (region) params.set('region', region);

  $('status').textContent = 'Loading…';
  try {
    const query = params.toString();
    const data = await getJSON(query ? `${API}?${query}` : API, listRequest.signal);
    const list = Array.isArray(data) ? data.map(normalize) : [];
    $('status').textContent = list.length ? '' : 'No countries found.';
    $('grid').innerHTML = list.map((c) => `
      <a class="card" href="#/country/${encodeURIComponent(c.code)}">
        <img src="${esc(c.flag)}" alt="${esc(c.name)} flag" loading="lazy">
        <div class="card__body">
          <h2>${esc(c.name)}</h2>
          ${line('Population', c.population)}
          ${line('Region', c.region)}
          ${line('Capital', c.capital)}
        </div>
      </a>`).join('');
  } catch (err) {
    if (err.name === 'AbortError') return;
    console.error(err);
    $('grid').innerHTML = '';
    $('status').textContent = 'Could not load data. Please try again.';
  }
}

$('search').addEventListener('input', () => {
  clearTimeout(timer);
  timer = setTimeout(loadList, 400); // har bir harfda emas, yozish to'xtaganda
});
$('region').addEventListener('change', () => {
  clearTimeout(timer);
  loadList();
});

/* ---------- Bitta mamlakat sahifasi ---------- */
let detailRequest;

async function loadDetail(code) {
  detailRequest = new AbortController();
  const { signal } = detailRequest;
  const body = $('detailBody');
  body.innerHTML = '<p class="status">Loading…</p>';
  try {
    let data = await getJSON(`${API}/${code}`, signal);
    if (Array.isArray(data)) data = data[0];
    if (!data) {
      body.innerHTML = '<p class="status">Country not found.</p>';
      return;
    }
    const c = normalize(data);

    // Qo'shni davlatlar: har biri kodi orqali olinadi
    const borders = await Promise.all(c.borders.map(async (item) => {
      const id = typeof item === 'string' ? item : item.cca3 ?? item.code;
      try {
        let found = await getJSON(`${API}/${encodeURIComponent(id)}`, signal);
        if (Array.isArray(found)) found = found[0];
        return { id, name: found ? normalize(found).name : id };
      } catch (e) {
        return { id, name: id };
      }
    }));
    if (signal.aborted) return;

    body.innerHTML = `
      <article class="detail">
        <img src="${esc(c.flag)}" alt="${esc(c.name)} flag">
        <div>
          <h1>${esc(c.name)}</h1>
          <div class="info">
            <div>
              ${line('Native Name', c.native)}
              ${line('Population', c.population)}
              ${line('Region', c.region)}
              ${line('Sub Region', c.subregion)}
              ${line('Capital', c.capital)}
            </div>
            <div>
              ${line('Top Level Domain', c.tld)}
              ${line('Currencies', c.currencies)}
              ${line('Languages', c.languages)}
            </div>
          </div>
          <div class="borders">
            <b>Border Countries:</b>
            ${borders.map((x) => `<a class="btn box" href="#/country/${encodeURIComponent(x.id)}">${esc(x.name)}</a>`).join('') || 'None'}
          </div>
        </div>
      </article>`;
  } catch (err) {
    if (err.name === 'AbortError') return;
    console.error(err);
    body.innerHTML = '<p class="status">Could not load data. Please try again.</p>';
  }
}

/* ---------- Sahifalar (yangilanganda ham joyida qoladi) ---------- */
function route() {
  detailRequest?.abort();
  const match = location.hash.match(/^#\/country\/([^/]+)$/);
  $('home').hidden = Boolean(match);
  $('detail').hidden = !match;
  if (match) {
    window.scrollTo(0, 0);
    loadDetail(match[1]);
  }
}
$('backBtn').addEventListener('click', () => { location.hash = '#/'; });
window.addEventListener('hashchange', route);

route();
loadList();
