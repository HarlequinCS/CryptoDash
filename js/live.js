const container = document.querySelector('.container');

function fetchCoins() {
  fetch('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=30&page=1&sparkline=false')
    .then(res => res.json())
    .then(coins => {
      coins.forEach(coin => {
        let card = document.querySelector(`#${coin.id}`);
        
        if (!card) {
          // create card first time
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
            <div class="coin-price">
              <span class="price">$${coin.current_price.toFixed(2)}</span>
              <span class="change">${coin.price_change_percentage_24h.toFixed(2)}%</span>
            </div>
          `;
          container.appendChild(card);
        } else {
          // update values smoothly
          const priceEl = card.querySelector('.price');
          const changeEl = card.querySelector('.change');

          // optional animation highlight
          if (coin.current_price.toFixed(2) != priceEl.textContent.replace('$','')) {
            priceEl.style.transition = 'all 0.5s';
            priceEl.style.color = coin.price_change_percentage_24h >= 0 ? '#30ff20' : '#ff4040';
            priceEl.textContent = `$${coin.current_price.toFixed(2)}`;
          }

          changeEl.textContent = `${coin.price_change_percentage_24h.toFixed(2)}%`;
          card.className = `coin ${coin.price_change_percentage_24h < 0 ? 'falling' : 'rising'}`;
        }
      });
    })
    .catch(err => console.error(err));
}

// initial fetch
fetchCoins();
// fetch every 20s
setInterval(fetchCoins, 20000);
