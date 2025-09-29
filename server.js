const express = require('express');
const fetch = require('node-fetch');

const app = express();
const PORT = process.env.PORT || 3000;

// Basic CORS for local dev
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// Proxy to CoinGecko
app.get('/coingecko/*', async (req, res) => {
  try {
    const targetUrl = 'https://api.coingecko.com/' + req.params[0] + (req._parsedUrl.search || '');
    const upstream = await fetch(targetUrl, { headers: { 'accept': 'application/json' } });
    res.status(upstream.status);
    upstream.headers.forEach((v, k) => {
      if (!['content-security-policy', 'content-encoding'].includes(k)) {
        res.setHeader(k, v);
      }
    });
    const body = await upstream.buffer();
    res.send(body);
  } catch (e) {
    res.status(502).json({ error: 'proxy_failed', detail: String(e) });
  }
});

app.listen(PORT, () => {
  console.log(`Dev proxy listening on http://localhost:${PORT}`);
});


