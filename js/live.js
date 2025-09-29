const grid = document.querySelector('.coins-grid');
const searchInput = document.getElementById('searchInput');
const sortSelect = document.getElementById('sortSelect');
const lastUpdatedEl = document.getElementById('lastUpdated');

let allCoins = [];
let filteredCoins = [];

function formatUsd(value) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value);
  } catch (e) {
    return `$${Number(value).toFixed(2)}`;
  }
}

function ensureCard(coin) {
  let card = document.getElementById(coin.id);
  if (!card) {
    card = document.createElement('div');
    card.className = `coin ${coin.price_change_percentage_24h < 0 ? 'falling' : 'rising'}`;
    card.id = coin.id;
    card.innerHTML = `
      <div class="coin-logo">
        <img src="${coin.image}" alt="${coin.id}">
      </div>
      <div class="coin-name">
        <h3>${coin.name}</h3>
        <span>/USD</span>
      </div>
      <div class="coin-chart">
        <canvas class="sparkline" width="220" height="48" aria-label="7d price sparkline for ${coin.name}"></canvas>
      </div>
      <div class="coin-price">
        <span class="price">${formatUsd(coin.current_price)}</span>
        <span class="change">${coin.price_change_percentage_24h.toFixed(2)}%</span>
      </div>
    `;
    grid?.appendChild(card);
  }
  return card;
}

function drawSparkline(canvas, data, isUp) {
  if (!canvas || !data || data.length === 0) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  const xStep = w / (data.length - 1);

  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = isUp ? '#30ff20' : '#ff4040';
  ctx.beginPath();
  data.forEach((v, i) => {
    const x = i * xStep;
    const y = h - ((v - min) / range) * h;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function updateCard(card, coin) {
  const priceEl = card.querySelector('.price');
  const changeEl = card.querySelector('.change');
  if (priceEl) priceEl.textContent = formatUsd(Number(coin.current_price.toFixed(2)));
  if (changeEl) changeEl.textContent = `${coin.price_change_percentage_24h.toFixed(2)}%`;
  card.className = `coin ${coin.price_change_percentage_24h < 0 ? 'falling' : 'rising'}`;

  const canvas = card.querySelector('canvas.sparkline');
  const series = coin.sparkline_in_7d?.price || [];
  drawSparkline(canvas, series, coin.price_change_percentage_24h >= 0);
}

function renderCoins(coins) {
  if (!grid) return;
  // Create missing cards and update all without clearing the grid to prevent blink
  coins.forEach((coin) => {
    const card = ensureCard(coin);
    updateCard(card, coin);
  });

  // Reorder cards to match the sorted array order without clearing
  const fragment = document.createDocumentFragment();
  coins.forEach((coin) => {
    const card = document.getElementById(coin.id);
    if (card) fragment.appendChild(card);
  });
  grid.appendChild(fragment);
}

function applyFilters() {
  const query = (searchInput?.value || '').trim().toLowerCase();
  const sort = sortSelect?.value || 'market_cap_desc';

  filteredCoins = allCoins.filter((c) => {
    if (!query) return true;
    const name = (c.name || '').toLowerCase();
    const symbol = (c.symbol || '').toLowerCase();
    return name.includes(query) || symbol.includes(query);
  });

  switch (sort) {
    case 'market_cap_asc':
      filteredCoins.sort((a,b) => (a.market_cap||0) - (b.market_cap||0));
      break;
    case 'price_desc':
      filteredCoins.sort((a,b) => b.current_price - a.current_price);
      break;
    case 'price_asc':
      filteredCoins.sort((a,b) => a.current_price - b.current_price);
      break;
    case 'change_desc':
      filteredCoins.sort((a,b) => (b.price_change_percentage_24h||0) - (a.price_change_percentage_24h||0));
      break;
    case 'change_asc':
      filteredCoins.sort((a,b) => (a.price_change_percentage_24h||0) - (b.price_change_percentage_24h||0));
      break;
    case 'name_asc':
      filteredCoins.sort((a,b) => (a.name||'').localeCompare(b.name||''));
      break;
    case 'name_desc':
      filteredCoins.sort((a,b) => (b.name||'').localeCompare(a.name||''));
      break;
    default: // market_cap_desc
      filteredCoins.sort((a,b) => (b.market_cap||0) - (a.market_cap||0));
  }

  renderCoins(filteredCoins);
}

function fetchCoins() {
  const url = 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=60&page=1&sparkline=true';
  fetch(url)
    .then((res) => res.json())
    .then((coins) => {
      allCoins = Array.isArray(coins) ? coins : [];
      applyFilters();
      if (lastUpdatedEl) {
        const now = new Date();
        lastUpdatedEl.textContent = `${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      }
    })
    .catch((err) => console.error(err));
}

if (searchInput) {
  searchInput.addEventListener('input', () => applyFilters());
}
if (sortSelect) {
  sortSelect.addEventListener('change', () => applyFilters());
}

fetchCoins();
setInterval(fetchCoins, 20000);
