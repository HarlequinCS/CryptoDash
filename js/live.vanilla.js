(function() {
  const API = 'https://api.coingecko.com/api/v3';

  const grid = document.getElementById('coinsGrid');
  const searchInput = document.getElementById('searchInput');
  const sortSelect = document.getElementById('sortSelect');
  const lastUpdatedEl = document.getElementById('lastUpdated');

  // Check if elements exist
  if (!grid || !searchInput || !sortSelect || !lastUpdatedEl) {
    console.error('Required elements not found');
    return;
  }

  let coins = [];
  let filtered = [];

  function usd(value) {
    try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(Number(value)); }
    catch (_) { return `$${Number(value||0).toFixed(2)}`; }
  }
  function percent(value) {
    const n = Number(value);
    if (Number.isNaN(n)) return '—';
    return `${n.toFixed(2)}%`;
  }

  function drawSparkline(canvas, series, isUp) {
    if (!canvas || !Array.isArray(series) || series.length < 2) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const min = Math.min(...series);
    const max = Math.max(...series);
    const range = max - min || 1;
    const xStep = w / (series.length - 1);
    ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = isUp ? '#30ff20' : '#ff4040';
    ctx.beginPath();
    series.forEach((v, i) => {
      const x = i * xStep;
      const y = h - ((v - min) / range) * h;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  function createCard(c) {
    const isUp = Number(c.price_change_percentage_24h||0) >= 0;
    const card = document.createElement('div');
    card.className = `coin ${isUp ? 'rising' : 'falling'}`;
    card.id = c.id;
    card.innerHTML = `
      <div class="coin-logo">
        <img src="${c.image}" alt="${c.id}" onerror="this.style.visibility='hidden'">
      </div>
      <div class="coin-name">
        <div>
          <h3>${c.name}</h3>
          <span>/${(c.symbol||'').toUpperCase()}</span>
        </div>
      </div>
      <div class="coin-chart"></div>
      <div class="coin-price">
        <span class="price">${usd(c.current_price)}</span>
        <span class="change">${percent(c.price_change_percentage_24h)}</span>
      </div>
    `;
    card.addEventListener('click', () => openModal(c.id));
    grid.appendChild(card);
    
    // Force animation to trigger
    setTimeout(() => {
      card.style.animation = 'cardEntrance 0.6s cubic-bezier(0.68, -0.55, 0.265, 1.55) forwards';
    }, 10);
    
    return card;
  }

  function updateCard(card, c) {
    const isUp = Number(c.price_change_percentage_24h||0) >= 0;
    const priceEl = card.querySelector('.price');
    const changeEl = card.querySelector('.change');
    
    // Animate price changes
    if (priceEl) {
      const oldPrice = priceEl.textContent;
      const newPrice = usd(c.current_price);
      if (oldPrice !== newPrice) {
        priceEl.classList.add('updating');
        priceEl.textContent = newPrice;
        setTimeout(() => priceEl.classList.remove('updating'), 800);
      }
    }
    
    if (changeEl) changeEl.textContent = percent(c.price_change_percentage_24h);
    card.className = `coin ${isUp ? 'rising' : 'falling'}`;
  }

  function render(list) {
    // Ensure cards exist and update content without clearing grid (prevents blink)
    list.forEach((c) => {
      let card = document.getElementById(c.id);
      if (!card) card = createCard(c);
      updateCard(card, c);
    });
    // Reorder DOM to match list order
    const frag = document.createDocumentFragment();
    list.forEach((c) => {
      const card = document.getElementById(c.id);
      if (card) frag.appendChild(card);
    });
    grid.appendChild(frag);
  }

  function applyFilters() {
    const q = (searchInput?.value || '').trim().toLowerCase();
    const sort = sortSelect?.value || 'market_cap_desc';
    filtered = coins.filter(c => !q || c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q));
    switch (sort) {
      case 'market_cap_asc': filtered.sort((a,b) => Number(a.marketCapUsd||0) - Number(b.marketCapUsd||0)); break;
      case 'price_desc': filtered.sort((a,b) => Number(b.priceUsd) - Number(a.priceUsd)); break;
      case 'price_asc': filtered.sort((a,b) => Number(a.priceUsd) - Number(b.priceUsd)); break;
      case 'change_desc': filtered.sort((a,b) => Number(b.changePercent24Hr||0) - Number(a.changePercent24Hr||0)); break;
      case 'change_asc': filtered.sort((a,b) => Number(a.changePercent24Hr||0) - Number(b.changePercent24Hr||0)); break;
      case 'name_asc': filtered.sort((a,b) => (a.name||'').localeCompare(b.name||'')); break;
      case 'name_desc': filtered.sort((a,b) => (b.name||'').localeCompare(a.name||'')); break;
      default: filtered.sort((a,b) => Number(b.marketCapUsd||0) - Number(a.marketCapUsd||0));
    }
    render(filtered);
  }

  function fetchJson(url) {
    return fetch(url).then(async (r) => {
      if (!r.ok) {
        const text = await r.text().catch(() => '');
        throw new Error(`HTTP ${r.status} ${r.statusText}: ${text}`);
      }
      return r.json();
    });
  }

  function fetchList() {
    const url = `${API}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=60&page=1&sparkline=false`;
    return fetchJson(url).then(arr => Array.isArray(arr) ? arr : []);
  }
  function fetchHistory(id) {
    // 90 days daily history from CoinGecko
    const url = `${API}/coins/${id}/market_chart?vs_currency=usd&days=90&interval=daily`;
    return fetchJson(url)
      .then(json => Array.isArray(json?.prices) ? json.prices.map(p => Number(p[1])).filter(Boolean) : [])
      .catch(() => []);
  }

  function refresh() {
    fetchList().then(async (list) => {
      // Keep initial cards light (no prefetch sparkline)
      coins = list.slice(0, 60).map(c => ({
        id: c.id,
        symbol: c.symbol,
        name: c.name,
        image: c.image,
        current_price: c.current_price,
        price_change_percentage_24h: c.price_change_percentage_24h,
        market_cap: c.market_cap,
      }));
      const now = new Date();
      if (lastUpdatedEl) lastUpdatedEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      applyFilters();
    }).catch((e) => {
      // Fallback with mock data
      coins = [
        {
          id: 'bitcoin',
          symbol: 'btc',
          name: 'Bitcoin',
          image: 'https://assets.coingecko.com/coins/images/1/large/bitcoin.png',
          current_price: 45000,
          price_change_percentage_24h: 2.5,
          market_cap: 850000000000
        },
        {
          id: 'ethereum',
          symbol: 'eth',
          name: 'Ethereum',
          image: 'https://assets.coingecko.com/coins/images/279/large/ethereum.png',
          current_price: 3200,
          price_change_percentage_24h: -1.2,
          market_cap: 380000000000
        }
      ];
      if (lastUpdatedEl) lastUpdatedEl.textContent = 'Demo mode';
      applyFilters();
    });
  }

  // Modal
  function openModal(coinId) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    
    // Prevent body scroll when modal is open
    document.body.style.overflow = 'hidden';
    
    const closeModal = () => {
      overlay.style.animation = 'modalFadeOut 0.3s ease forwards';
      document.body.style.overflow = '';
      setTimeout(() => {
        if (document.body.contains(overlay)) {
          document.body.removeChild(overlay);
        }
      }, 300);
    };
    
    overlay.addEventListener('click', closeModal);

    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.addEventListener('click', (e) => e.stopPropagation());
    modal.innerHTML = `
      <button class="modal-close" aria-label="Close">✕</button>
      <div class="modal-loading">Loading…</div>
    `;
    modal.querySelector('.modal-close').addEventListener('click', closeModal);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    
    // Add keyboard support
    const handleKeydown = (e) => {
      if (e.key === 'Escape') {
        closeModal();
        document.removeEventListener('keydown', handleKeydown);
      }
    };
    document.addEventListener('keydown', handleKeydown);
    
    // Add touch support for mobile
    let startY = 0;
    overlay.addEventListener('touchstart', (e) => {
      startY = e.touches[0].clientY;
    });
    
    overlay.addEventListener('touchmove', (e) => {
      const currentY = e.touches[0].clientY;
      const diff = startY - currentY;
      
      // Swipe down to close
      if (diff < -50) {
        closeModal();
      }
    });

    Promise.all([
      fetchJson(`${API}/coins/${coinId}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=true`).catch(() => ({})),
      fetchHistory(coinId)
    ]).then(([detail, series]) => {
      const d = detail || {};
      modal.innerHTML = `
        <button class="modal-close" aria-label="Close">✕</button>
        <div class="modal-content">
          <div class="modal-header">
            <img src="${d.image?.large || d.image?.small || ''}" alt="${d.id}" onerror="this.style.visibility='hidden'">
            <div>
              <h2>${d.name} <small>(${(d.symbol||'').toUpperCase()})</small></h2>
              <p class="muted">Rank #${d.market_cap_rank||'—'}</p>
            </div>
          </div>
          <div style="background: var(--panel-2); border: 1px solid var(--border); border-radius: 12px; padding: 12px; overflow-x: auto;">
            <canvas id="modalSpark" width="800" height="160" style="max-width: 100%; height: auto;"></canvas>
          </div>
          <div class="modal-grid">
            <div class="metric"><span class="label">Price</span><span class="value">${usd(d.market_data?.current_price?.usd)}</span></div>
            <div class="metric"><span class="label">24h Change</span><span class="value ${(Number(d.market_data?.price_change_percentage_24h)||0)>=0?'up':'down'}">${percent(d.market_data?.price_change_percentage_24h)}</span></div>
            <div class="metric"><span class="label">Market Cap</span><span class="value">${usd(d.market_data?.market_cap?.usd)}</span></div>
            <div class="metric"><span class="label">24h Volume</span><span class="value">${usd(d.market_data?.total_volume?.usd)}</span></div>
            <div class="metric"><span class="label">Circulating Supply</span><span class="value">${Number(d.market_data?.circulating_supply||0).toLocaleString()}</span></div>
            <div class="metric"><span class="label">Max Supply</span><span class="value">${d.market_data?.max_supply?Number(d.market_data.max_supply).toLocaleString():'—'}</span></div>
          </div>
          <div class="modal-links">
            ${(d.links?.blockchain_site?.[0] ? `<a href="${d.links.blockchain_site[0]}" target="_blank" rel="noreferrer">Explorer</a>` : '')}
            ${(d.links?.homepage?.[0] ? `<a href="${d.links.homepage[0]}" target="_blank" rel="noreferrer">Website</a>` : '')}
          </div>
        </div>
      `;
      modal.querySelector('.modal-close').addEventListener('click', () => document.body.removeChild(overlay));
      const canvas = modal.querySelector('#modalSpark');
      
      // Make chart responsive
      const resizeCanvas = () => {
        const container = canvas.parentElement;
        const maxWidth = Math.min(800, container.clientWidth - 24);
        canvas.width = maxWidth;
        canvas.height = Math.max(120, maxWidth * 0.2);
        drawSparkline(canvas, series, Number(d.market_data?.price_change_percentage_24h||0) >= 0);
      };
      
      resizeCanvas();
      window.addEventListener('resize', resizeCanvas);
      
       // Clean up resize listener when modal closes
       const closeButton = modal.querySelector('.modal-close');
       closeButton.addEventListener('click', () => {
         window.removeEventListener('resize', resizeCanvas);
         closeModal();
       });
    }).catch(() => {
      modal.innerHTML = `<button class="modal-close" aria-label="Close">✕</button><div class="modal-loading">Failed to load data.</div>`;
      modal.querySelector('.modal-close').addEventListener('click', closeModal);
    });
  }

  // Events
  if (searchInput) searchInput.addEventListener('input', applyFilters);
  if (sortSelect) sortSelect.addEventListener('change', applyFilters);

  // Show loading state
  grid.innerHTML = '<div style="color: white; padding: 20px; text-align: center;">Loading crypto data...</div>';

  // Init
  refresh();
  // Reduce API calls to every 60 seconds to avoid rate limiting
  setInterval(refresh, 60000);
})();


