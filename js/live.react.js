/* global React, ReactDOM */

const { useEffect, useMemo, useState, useCallback } = React;

// CoinCap API works on static (CORS-enabled)
const API_URL = 'https://api.coincap.io/v2';

function usd(value) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value);
  } catch (_) {
    return `$${Number(value).toFixed(2)}`;
  }
}

function percent(value) {
  if (value === null || value === undefined) return '—';
  return `${value.toFixed(2)}%`;
}

function Spark({ series = [], isUp, width = 280, height = 56 }) {
  const ref = React.useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!series || series.length < 2) return;
    const min = Math.min(...series);
    const max = Math.max(...series);
    const range = max - min || 1;
    const xStep = w / (series.length - 1);
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = isUp ? '#30ff20' : '#ff4040';
    ctx.beginPath();
    series.forEach((v, i) => {
      const x = i * xStep;
      const y = h - ((v - min) / range) * h;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }, [series, isUp]);
  return (
    <canvas className="sparkline" width={width} height={height} aria-hidden ref={ref} />
  );
}

function CoinCard({ coin, onOpen }) {
  const isUp = (coin.changePercent24Hr || 0) >= 0;
  return (
    <div className={`coin ${isUp ? 'rising' : 'falling'}`} id={coin.id} onClick={() => onOpen(coin)} style={{ cursor: 'pointer' }}>
      <div className="coin-logo">
        <img src={coin.icon} alt={coin.id} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
      </div>
      <div className="coin-name">
        <div>
          <h3>{coin.name}</h3>
          <span>/{(coin.symbol || '').toUpperCase()}</span>
        </div>
      </div>
      <div className="coin-chart"></div>
      <div className="coin-price">
        <span className="price">{usd(Number(coin.priceUsd))}</span>
        <span className="change">{percent(Number(coin.changePercent24Hr))}</span>
      </div>
    </div>
  );
}

function Modal({ coinId, onClose }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    if (!coinId) return;
    setLoading(true);
    Promise.all([
      fetch(`${API_URL}/assets/${coinId}`).then(r => r.json()),
      fetch(`${API_URL}/assets/${coinId}/history?interval=d1`).then(r => r.json())
    ])
      .then(([detail, hist]) => {
        setData(detail?.data || null);
        const series = (hist?.data || []).map(p => Number(p.priceUsd)).filter(Boolean);
        setHistory(series);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [coinId]);

  if (!coinId) return null;

  return (
    <div className="modal-overlay" role="dialog" aria-modal onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        {loading && <div className="modal-loading">Loading…</div>}
        {!loading && data && (
          <div className="modal-content">
            <div className="modal-header">
              <img src={`https://assets.coincap.io/assets/icons/${(data.symbol||'').toLowerCase()}@2x.png`} alt={data.id} />
              <div>
                <h2>{data.name} <small>({data.symbol?.toUpperCase()})</small></h2>
                <p className="muted">Rank #{data.rank}</p>
              </div>
            </div>
            <div style={{ background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: 12, padding: 12 }}>
              <Spark series={history} isUp={(Number(data.changePercent24Hr)||0) >= 0} width={800} height={160} />
            </div>
            <div className="modal-grid">
              <div className="metric">
                <span className="label">Price</span>
                <span className="value">{usd(Number(data.priceUsd))}</span>
              </div>
              <div className="metric">
                <span className="label">24h Change</span>
                <span className={`value ${(Number(data.changePercent24Hr)||0) >= 0 ? 'up' : 'down'}`}>{percent(Number(data.changePercent24Hr))}</span>
              </div>
              <div className="metric">
                <span className="label">Market Cap</span>
                <span className="value">{usd(Number(data.marketCapUsd))}</span>
              </div>
              <div className="metric">
                <span className="label">24h Volume</span>
                <span className="value">{usd(Number(data.volumeUsd24Hr))}</span>
              </div>
              <div className="metric">
                <span className="label">Circulating Supply</span>
                <span className="value">{Number(data.supply || 0).toLocaleString()}</span>
              </div>
              <div className="metric">
                <span className="label">Max Supply</span>
                <span className="value">{data.maxSupply ? Number(data.maxSupply).toLocaleString() : '—'}</span>
              </div>
            </div>
            <div className="modal-links">
              {data.explorer && <a href={data.explorer} target="_blank" rel="noreferrer">Explorer</a>}
              {data.website && <a href={data.website} target="_blank" rel="noreferrer">Website</a>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function App() {
  const [coins, setCoins] = useState([]);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('market_cap_desc');
  const [lastUpdated, setLastUpdated] = useState('—');
  const [activeId, setActiveId] = useState(null);

  const fetchCoins = useCallback(() => {
    fetch(`${API_URL}/assets?limit=60`)
      .then(r => r.json())
      .then(json => {
        const list = (json?.data || []).map((c) => ({
          id: c.id,
          symbol: c.symbol,
          name: c.name,
          priceUsd: c.priceUsd,
          changePercent24Hr: c.changePercent24Hr,
          marketCapUsd: c.marketCapUsd,
          icon: `https://assets.coincap.io/assets/icons/${(c.symbol||'').toLowerCase()}@2x.png`,
        }));
        setCoins(list);
        const now = new Date();
        setLastUpdated(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchCoins();
    const id = setInterval(fetchCoins, 20000);
    return () => clearInterval(id);
  }, [fetchCoins]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let arr = coins.filter(c => !q || c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q));
    switch (sort) {
      case 'market_cap_asc':
        arr.sort((a,b) => Number(a.marketCapUsd||0) - Number(b.marketCapUsd||0));
        break;
      case 'price_desc':
        arr.sort((a,b) => Number(b.priceUsd) - Number(a.priceUsd));
        break;
      case 'price_asc':
        arr.sort((a,b) => Number(a.priceUsd) - Number(b.priceUsd));
        break;
      case 'change_desc':
        arr.sort((a,b) => Number(b.changePercent24Hr||0) - Number(a.changePercent24Hr||0));
        break;
      case 'change_asc':
        arr.sort((a,b) => Number(a.changePercent24Hr||0) - Number(b.changePercent24Hr||0));
        break;
      case 'name_asc':
        arr.sort((a,b) => (a.name||'').localeCompare(b.name||''));
        break;
      case 'name_desc':
        arr.sort((a,b) => (b.name||'').localeCompare(a.name||''));
        break;
      default:
        arr.sort((a,b) => Number(b.marketCapUsd||0) - Number(a.marketCapUsd||0));
    }
    return arr;
  }, [coins, query, sort]);

  return (
    <>
      <div className="controls container" style={{ paddingTop: 0 }}>
        <div className="search"><input type="search" placeholder="Search coin" value={query} onChange={e => setQuery(e.target.value)} /></div>
        <div className="sort">
          <select value={sort} onChange={e => setSort(e.target.value)}>
            <option value="market_cap_desc">Market Cap ↓</option>
            <option value="market_cap_asc">Market Cap ↑</option>
            <option value="price_desc">Price ↓</option>
            <option value="price_asc">Price ↑</option>
            <option value="change_desc">24h Change ↓</option>
            <option value="change_asc">24h Change ↑</option>
            <option value="name_asc">Name A→Z</option>
            <option value="name_desc">Name Z→A</option>
          </select>
        </div>
        <div className="meta"><span id="lastUpdated">{lastUpdated}</span></div>
      </div>
      <div className="container">
        <div className="coins-grid">
          {filtered.map((c) => (
            <CoinCard key={c.id} coin={c} onOpen={(coin) => setActiveId(coin.id)} />
          ))}
        </div>
      </div>
      <Modal coinId={activeId} onClose={() => setActiveId(null)} />
    </>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);


