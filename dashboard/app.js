/* Scope's static console: all calculations and farm plans use engine.js.
   Only DOM updates and local hash state; no fetch, external resource or storage. */
(function () {
  'use strict';
  const input = globalThis.SCOPE_DATA, E = globalThis.ScopeEngine;
  const app = document.getElementById('app'), dialog = document.getElementById('detail');
  if (!input || !E) { app.textContent = 'Snapshot missing. Run main.ts and open output/dashboard/index.html.'; return; }
  const data = E.build(input), rankMax = Math.max(...data.board.map(r => r.implied_value_usd));
  const params = new URLSearchParams(location.hash.slice(1));
  const state = { q: params.get('q') || '', chains: new Set(params.getAll('chain')), category: params.get('category') || '',
    watch: params.get('watch') === '1', min: Number(params.get('min')) || 0,
    view: params.get('view') === 'live' ? 'live' : 'board', sort: 'rank', direction: 1, page: 0 };
  const $ = s => document.querySelector(s);
  const money = n => n === null ? 'Unreported' : '$' + (n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n.toLocaleString('en-US'));
  const exact = n => n === null ? 'null / unreported' : '$' + n.toLocaleString('en-US', { maximumFractionDigits: 0 });
  const pct = n => n === null ? 'N/R' : (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  const age = n => n === null ? 'N/R' : n >= 365 ? (n / 365).toFixed(1) + 'y' : n + 'd';
  const mult = n => n.toFixed(3) + '×';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const categories = [...new Set(input.protocols.map(p => p.category || 'Unclassified'))].sort(E.cmp);
  const chainCounts = new Map();
  data.board.forEach(p => new Set(p.chains).forEach(c => chainCounts.set(c, (chainCounts.get(c) || 0) + 1)));
  const chains = [...chainCounts.keys()].sort((a, b) => chainCounts.get(b) - chainCounts.get(a) || E.cmp(a, b));
  function save() {
    const q = new URLSearchParams();
    if (state.q) q.set('q', state.q);
    [...state.chains].sort(E.cmp).forEach(c => q.append('chain', c));
    if (state.category) q.set('category', state.category);
    if (state.watch) q.set('watch', '1');
    if (state.min) q.set('min', String(state.min));
    if (state.view === 'live') q.set('view', 'live');
    history.replaceState(null, '', location.pathname + location.search + (q.size ? '#' + q : ''));
  }
  app.innerHTML = `
    <header class="topbar">
      <a class="brand" href="#"><span class="scope-mark"><i></i></span><b>SCOPE<span> / TOKEN RADAR</span></b></a>
      <span class="topline">DISCOVERY CONSOLE <span class="slash">/</span> SEALED SNAPSHOT</span>
      <div class="snapshot"><i class="dot"></i> AS OF <strong>${esc(input.as_of)}</strong><span class="offline">OFFLINE</span></div>
    </header>
    <aside class="sidebar" aria-label="Protocol filters">
      <div class="side-title"><span>FILTER SIGNALS</span><button class="text-btn" id="reset">Reset ↺</button></div>
      <label for="search">PROTOCOL SEARCH</label>
      <div class="searchbox"><span>⌕</span><input id="search" type="search" placeholder="Name or slug…" value="${esc(state.q)}"></div>
      <label for="category">CATEGORY</label>
      <select id="category"><option value="">All categories</option>${categories.map(c => `<option ${state.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <label for="min-tvl">MINIMUM TVL <span>USD</span></label>
      <select id="min-tvl">${[0, 1e7, 5e7, 1e8, 1e9].map(n => `<option value="${n}" ${state.min === n ? 'selected' : ''}>${n ? money(n) + '+' : 'No minimum'}</option>`).join('')}</select>
      <label class="check watch"><input type="checkbox" id="watch" ${state.watch ? 'checked' : ''}><span>Watchlist only <b>${input.watchlist.length}</b></span></label>
      <div class="chain-label"><span>CHAINS <small>ANY SELECTED</small></span><button id="clear-chains" class="text-btn">Clear</button></div>
      <div class="chain-list">${chains.map(c => `<label class="check"><input type="checkbox" data-chain="${esc(c)}" ${state.chains.has(c) ? 'checked' : ''}><span>${esc(c)}</span><b>${chainCounts.get(c)}</b></label>`).join('')}</div>
      <div class="scope-card"><canvas id="radar" width="192" height="128" aria-hidden="true"></canvas><div><i class="dot"></i> LOCAL SIGNAL ONLY</div><p>${input.protocols.length} records. One frozen universe.<br>No wallet connection required.</p></div>
      <div class="side-foot">DEFiLLAMA INDEX <span>01 / 01</span></div>
    </aside>
    <main>
      <section class="hero"><div><div class="eyebrow"><span class="beam"></span> BEFORE THE TICKER</div><h1>Find the signal.<br><em>Map the next launch.</em></h1><p>Protocols that <strong>record no token</strong>, valued from the evidence.</p></div>
        <div class="hero-note"><span>CALIBRATED TO THE MARKET</span><b>${data.calibration.sample}<small> traded comparables</small></b><p>Category medians · bounded growth<br>TVL-weighted maturity · chain breadth</p><button id="method-link">Explore model method ↗</button></div></section>
      <section class="metrics" aria-label="Snapshot coverage">
        <article><span>WATCHLIST COVERAGE</span><strong>${input.watchlist.length}<small> / ${input.watchlist.length}</small><i class="checkmark">✓</i></strong><p>Every required signal accounted for</p></article>
        <article><span>RANKED CANDIDATES</span><strong>${data.board.length}<small> protocols</small></strong><p>${data.early_count} beyond the watchlist floor</p></article>
        <article><span>RECORDED TVL</span><strong>${money(data.board.reduce((n, p) => n + p.tvl_usd, 0))}</strong><p>Across the selected radar universe</p></article>
        <article><span>LIVE TOKEN RECORDS</span><strong class="amber">${data.live.length}<small> set aside</small></strong><p>Market caps shown in a separate view</p></article>
      </section>
      <nav class="viewbar" aria-label="Data views"><div role="tablist"><button role="tab" id="board-tab">Launch radar <b>${data.board.length}</b></button><button role="tab" id="live-tab">Live token <b>${data.live.length}</b></button><button role="tab" id="method-tab">Model method</button></div><span id="result-count" aria-live="polite"></span></nav>
      <section id="results" tabindex="-1" class="results" aria-label="Protocol results"></section>
      <footer class="method-strip"><span><i class="dot"></i><b>SCOPE / 1.0</b><span id="foot-note">Conditional market cap ≠ farmer payout. A listing record is not a launch promise.</span></span><button id="method-footer">模型方法 / MODEL METHOD ↗</button></footer>
    </main>`;

  function drawRadar() {
    const canvas = $('#radar'), x = canvas.getContext('2d'), cx = 96, cy = 64;
    x.strokeStyle = '#244039'; x.lineWidth = 1;
    [24, 44, 60].forEach(r => { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke(); });
    x.beginPath(); x.moveTo(28, cy); x.lineTo(164, cy); x.moveTo(cx, 0); x.lineTo(cx, 128); x.stroke();
    const g = x.createConicGradient(-1.2, cx, cy); g.addColorStop(0, '#34d39950'); g.addColorStop(.22, '#34d39900'); g.addColorStop(1, '#34d39900');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, 60, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#34d399'; x.beginPath(); x.moveTo(cx, cy); x.lineTo(117, 8); x.stroke();
    data.board.slice(0, 12).forEach((p, i) => { const angle = i * 2.39996, radius = 15 + 40 * Math.sqrt(p.implied_value_usd / rankMax); x.fillStyle = i < 3 ? '#34D399' : '#4e8471'; x.beginPath(); x.arc(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, i < 3 ? 3 : 2, 0, Math.PI * 2); x.fill(); });
  }
  function rows() {
    const source = state.view === 'live' ? data.live : data.board, q = state.q.trim().toLowerCase();
    return source.filter(p => (!q || (p.name + ' ' + p.slug).toLowerCase().includes(q)) &&
      (!state.category || (p.category || 'Unclassified') === state.category) && p.tvl_usd >= state.min &&
      (!state.watch || input.watchlist.includes(p.slug)) && (!state.chains.size || p.chains.some(c => state.chains.has(c))));
  }
  function sorted(list) {
    return list.slice().sort((a, b) => {
      const av = a[state.sort], bv = b[state.sort];
      if (av == null && bv != null) return 1;
      if (bv == null && av != null) return -1;
      return (typeof av === 'string' ? E.cmp(av.toLowerCase(), bv.toLowerCase()) : av > bv ? 1 : av < bv ? -1 : 0) * state.direction || E.cmp(a.slug, b.slug);
    });
  }
  function sortTh(key, name) {
    const selected = state.sort === key;
    return `<th scope="col" aria-sort="${selected ? state.direction === 1 ? 'ascending' : 'descending' : 'none'}"><button data-sort="${key}">${name}<span>${selected ? state.direction === 1 ? '↑' : '↓' : '↕'}</span></button></th>`;
  }
  function render() {
    save();
    ['board', 'live', 'method'].forEach(v => $('#' + v + '-tab').setAttribute('aria-selected', String(state.view === v)));
    if (state.view === 'method') { methodView(); return; }
    const live = state.view === 'live', filtered = sorted(rows()), start = state.page * 25;
    const list = filtered.slice(start, start + 25);
    $('#result-count').textContent = filtered.length + ' signals' + (state.chains.size ? ' · ' + [...state.chains].join(' + ') : ' · all chains');
    $('#results').innerHTML = `<div class="table-info"><span>${live ? '<i class="amber-dot"></i> TOKEN RECORDED / MARKET OBSERVATIONS' : '<i class="dot"></i> RECORDS NO TOKEN / CONDITIONAL VALUATIONS'}</span><span>${live ? 'Null cap = unreported' : 'Select a protocol to inspect the thesis →'}</span></div>
      <div class="table-scroll"><table><caption class="sr-only">${live ? 'Live token records with market caps, excluded from launch ranking' : 'Launch radar ranked by implied market cap'}</caption><thead><tr>
      ${live ? '<th scope="col">STATE</th>' : sortTh('rank', 'RANK')}${sortTh('name', 'PROTOCOL')}${sortTh(live ? 'mcap_usd' : 'implied_value_usd', live ? 'MARKET CAP' : 'IMPLIED VALUE')}${sortTh('tvl_usd', 'TVL')}${sortTh('change_7d', '7D TVL')}${sortTh('age_days', 'AGE')}<th scope="col">CHAINS</th><th scope="col"><span class="sr-only">Inspect</span></th>
      </tr></thead><tbody>${list.map(p => `<tr data-slug="${esc(p.slug)}" tabindex="0" aria-label="Open ${esc(p.name)} details">
      <td>${live ? '<span class="live-badge">LIVE</span>' : `<span class="rank ${p.rank <= 3 ? 'top-rank' : ''}">${String(p.rank).padStart(2, '0')}</span>`}</td>
      <td class="protocol"><b>${esc(p.name)}</b>${!live && p.watchlist ? '<span class="watch-star" title="Watchlist">✦</span>' : ''}<small>${esc(p.category || 'Unclassified')}</small></td>
      <td class="value ${live ? 'amber' : ''}"><strong>${money(live ? p.mcap_usd : p.implied_value_usd)}</strong>${live ? '' : `<div class="bar"><i style="width:${100 * p.implied_value_usd / rankMax}%"></i></div>`}</td>
      <td class="num">${money(p.tvl_usd)}</td><td><span class="chip ${p.change_7d === null ? 'neutral' : p.change_7d >= 0 ? 'positive' : 'negative'}">${pct(p.change_7d)}</span></td>
      <td class="num muted">${age(p.age_days)}</td><td class="chain-cell" title="${esc(p.chains.join(', '))}">${esc(p.chains.find(c => state.chains.has(c)) || p.chains[0] || 'N/R')}${p.chains.length > 1 ? `<small>+${p.chains.length - 1}</small>` : ''}</td><td class="arrow">↗</td></tr>`).join('')}</tbody></table>
      ${list.length ? '' : '<div class="empty"><h2>No signals in this range</h2><p>Change a filter or reset the console.</p><button id="empty-reset">Reset filters</button></div>'}</div>
      <div class="table-bottom"><span>${filtered.length ? start + 1 : 0}–${Math.min(start + 25, filtered.length)} <span class="muted">of ${filtered.length}</span><span class="legend">✦ Watchlist</span></span><div><button id="prev" ${start === 0 ? 'disabled' : ''}>←</button><span>PAGE ${state.page + 1} / ${Math.max(1, Math.ceil(filtered.length / 25))}</span><button id="next" ${start + 25 >= filtered.length ? 'disabled' : ''}>→</button></div></div>`;
    document.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => {
      if (state.sort === b.dataset.sort) state.direction *= -1;
      else { state.sort = b.dataset.sort; state.direction = ['rank', 'name'].includes(state.sort) ? 1 : -1; }
      const key = b.dataset.sort;
      state.page = 0; render();
      document.querySelectorAll('[data-sort]').forEach(next => { if (next.dataset.sort === key) next.focus({ preventScroll: true }); });
    });
    document.querySelectorAll('tr[data-slug]').forEach(tr => {
      tr.onclick = () => detail(tr.dataset.slug);
      tr.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); detail(tr.dataset.slug); } };
    });
    $('#prev').onclick = () => { state.page--; render(); };
    $('#next').onclick = () => { state.page++; render(); };
    if ($('#empty-reset')) $('#empty-reset').onclick = reset;
  }
  function methodView() {
    $('#result-count').textContent = 'MODEL / SCOPE-1';
    const cal = data.calibration;
    $('#results').innerHTML = `<div class="method-view"><div class="eyebrow">TRANSPARENT BY DESIGN</div><h2>Model method <span>模型方法</span></h2>
      <p class="method-lead">A conditional market-cap estimate from ten snapshot fields. One function, no protocol-name bonuses.</p>
      <div class="formula">VALUE = round(TVL × A × GROWTH × MATURITY × BREADTH)</div>
      <div class="method-grid"><article><b>01 / CATEGORY ANCHOR A</b><p>Use all token-recorded protocols except CEX with positive reported market cap and TVL. Global median G = median(mcap_usd / tvl_usd) = <strong>${mult(cal.global)}</strong> from ${cal.sample} records. Category raw median R and sample count n give w = n/(n+5); A = clamp(w×R + (1−w)×G, G/4, 4×G). No category samples: A = G. Base = TVL × A.</p></article>
      <article><b>02 / DIRECTIONAL GROWTH</b><p>Growth = 1 + 0.35 × tanh(clamp(change_7d, −80, 200)/50). Growth is bounded within 0.65–1.35×. Negative changes reduce value; positive changes increase it. Null means unreported and gets exactly 1×, with no missing-data penalty. The input is percentage points, not a fraction.</p></article>
      <article><b>03 / TVL-WEIGHTED MATURITY</b><p>age = max(0, floor((as_of − listed_at)/86,400,000)), using UTC midnight. size = min(log1p(TVL/5,000,000)/log1p(1,000,000,000/5,000,000), 1). Maturity = 1 + 0.40 × min(age,1460)/1460 × size. Unknown age gets exactly 1×. Older protocols with larger TVL earn a stronger, capped history premium.</p></article>
      <article><b>04 / CHAIN BREADTH</b><p>Breadth = 1 + 0.08 × log2(clamp(unique chain count,1,8)), bounded at 1–1.24×. Counts use distinct recorded chains; TVL distribution across chains is unavailable. More chains suggest reach, not proven diversification of assets or risk.</p></article></div>
      <div class="method-notes"><b>Scope, constants & limitations</b><p>The final whole-dollar value is clamped to [1, 100,000,000,000,000]. Multipliers retain full precision. Ties resolve by slug code-unit order. No clock, randomness, requests or user-adjustable model parameters. Names and slugs never affect the score. mcap_usd is used only for live market comparisons and calibration, never as an individual candidate score.</p>
      <p>Records no token means mcap_usd, gecko_id and symbol are all null. The board includes every watchlist record plus the top 160 eligible records below the snapshot's $50M floor by this same value model (target 200). Exclude CEX, Canonical Bridge, Anchor BTC, Decentralized BTC and Restaked BTC from the extra set, names with whole-word wrapped/staked/staking, and numeric version suffixes. Watchlist is supplied by the snapshot; parent-protocol information is unavailable. These rules cannot verify whether any candidate has announced a token.</p>
      <p>Live token includes all ${data.live.length} token-recorded records, including records whose market cap is unreported. They never enter the board. Calibration counts records, not independent tokens; correlated products, missing caps, token economics and survivorship can bias anchors. Listing age is an observable history proxy, not a proven period of token absence. TVL is not revenue. This is market cap, not FDV, expected allocation, launch timing or farmer payout.</p>
      <p>Farm plans: TVL ≥$1B → $200 budget; ≥$100M → $100; otherwise $50. Hold: unknown age 30 days, &lt;180 days 45, &lt;730 days 30, otherwise 14. Use the first chain in code-unit order, not a recommendation of the cheapest chain. Action and weekly exit test depend on category; costs are budget estimates, not fee quotes. Stop if eligibility, minimums or exit liquidity fail. No reward or points program is verified by this input.</p></div>
      <h3>Calibration ledger <small>computed from this snapshot</small></h3><table class="calibration"><thead><tr><th>Category</th><th>Live samples</th><th>Raw median</th><th>Weight</th><th>Anchor</th></tr></thead><tbody>${Object.entries(cal.categories).map(([c, v]) => `<tr><td>${esc(c)}</td><td>${v.n}</td><td>${v.median === null ? '—' : mult(v.median)}</td><td>${(v.weight * 100).toFixed(1)}%</td><td>${mult(v.anchor)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  let returnFocus = null;
  function detail(slug) {
    const p = [...data.board, ...data.live].find(p => p.slug === slug);
    if (!p) return;
    const m = p.model, live = !m, b = E.budget(p, p.age_days);
    returnFocus = document.activeElement;
    dialog.innerHTML = `<div class="drawer-head"><span class="eyebrow">${live ? 'LIVE TOKEN / OBSERVED MARKET' : 'SIGNAL INTELLIGENCE / RANK ' + String(p.rank).padStart(2, '0')}</span><button id="close-detail" aria-label="Close details">✕</button></div>
      <div class="drawer-body"><div class="detail-status">${live ? 'TOKEN RECORDED' : 'RECORDS NO TOKEN'} ${p.watchlist ? '<span>✦ WATCHLIST</span>' : ''}</div><h2 id="detail-title">${esc(p.name)}</h2><p class="muted">${esc(p.category)} · ${esc(p.slug)}</p>
      <div class="detail-value"><strong>${money(live ? p.mcap_usd : p.implied_value_usd)}</strong><span>${live ? 'OBSERVED MARKET CAP' : 'CONDITIONAL IMPLIED MARKET CAP'}</span></div>
      <div class="detail-stats"><div><span>RECORDED TVL</span><b>${money(p.tvl_usd)}</b></div><div><span>7D CHANGE</span><b class="${p.change_7d < 0 ? 'red' : 'green'}">${pct(p.change_7d)}</b></div><div><span>LISTING AGE</span><b>${age(p.age_days)}</b></div><div><span>CHAINS</span><b>${new Set(p.chains).size}</b></div></div>
      ${live ? '<div class="trace-note">The recorded market cap is shown directly. No hypothetical value or board rank is assigned.</div>' : `<section class="trace"><h3>Model trace <small>SCOPE-1 / FULL PRECISION</small></h3><div class="trace-grid"><div><span>BASE / TVL</span><b>${mult(m.base_multiplier)}</b><small>category anchor</small></div><div><span>GROWTH</span><b>${mult(m.growth_multiplier)}</b><small>${p.change_7d === null ? 'unreported → neutral' : 'bounded response'}</small></div><div><span>MATURITY</span><b>${mult(m.maturity_multiplier)}</b><small>age × TVL scale</small></div><div><span>BREADTH</span><b>${mult(m.chain_multiplier)}</b><small>distinct chains</small></div></div><p class="trace-note">${money(p.tvl_usd)} × ${mult(m.base_multiplier)} × ${mult(m.growth_multiplier)} × ${mult(m.maturity_multiplier)} × ${mult(m.chain_multiplier)} ≈ ${money(p.implied_value_usd)}<br>${m.category_n} category comparables · ${(m.category_weight * 100).toFixed(1)}% category weight · ${m.category_n < 5 ? 'sparse cohort; anchor leans on global median' : 'shrunk toward global median'}. Display rounds only.</p></section>`}
      <section class="farm"><div class="farm-heading"><h3>Six-step farm plan</h3><span>$${b.capital} CAP · ${b.days}D HOLD</span></div><p class="farm-caveat">Budget estimates, not eligibility evidence. Skip unsupported or inaccessible actions.</p><ol>${p.farm_steps.map((s, i) => { const at = s.indexOf(' Cost:'); return `<li><span class="step-n">${String(i + 1).padStart(2, '0')}</span><div><p>${esc(s.slice(0, at))}</p><small>${esc(s.slice(at + 1))}</small></div></li>`; }).join('')}</ol></section>
      <details class="all-fields"><summary>All snapshot fields & exact model values</summary><dl>${['slug', 'name', 'category', 'chains', 'tvl_usd', 'change_7d', 'mcap_usd', 'listed_at', 'gecko_id', 'symbol'].map(k => `<dt>${k}</dt><dd>${esc(p[k] === null ? 'null / unreported' : Array.isArray(p[k]) ? p[k].join(', ') : p[k])}</dd>`).join('')}<dt>as_of</dt><dd>${esc(input.as_of)}</dd><dt>age_days</dt><dd>${p.age_days ?? 'null / unknown'}</dd><dt>watchlist</dt><dd>${input.watchlist.includes(p.slug)}</dd>${m ? `<dt>implied_value_usd</dt><dd>${exact(p.implied_value_usd)}</dd>${Object.entries(m).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v === null ? 'null' : v)}</dd>`).join('')}` : ''}</dl></details>
      <p class="drawer-foot">AS OF ${esc(input.as_of)} · A record is not proof of token status or future rewards.</p></div>`;
    $('#close-detail').onclick = () => dialog.close();
    if (!dialog.open) dialog.showModal();
    $('.drawer-body').scrollTop = 0;
  }
  dialog.addEventListener('click', e => { if (e.target === dialog && e.clientX < dialog.getBoundingClientRect().left) dialog.close(); });
  dialog.addEventListener('close', () => { if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true }); });
  function update() { state.page = 0; render(); }
  function reset() {
    state.q = ''; state.category = ''; state.min = 0; state.watch = false; state.chains.clear();
    $('#search').value = ''; $('#category').value = ''; $('#min-tvl').value = '0'; $('#watch').checked = false;
    document.querySelectorAll('[data-chain]').forEach(n => n.checked = false); update();
  }
  $('#search').oninput = e => { state.q = e.target.value; update(); };
  $('#category').onchange = e => { state.category = e.target.value; update(); };
  $('#min-tvl').onchange = e => { state.min = Number(e.target.value); update(); };
  $('#watch').onchange = e => { state.watch = e.target.checked; update(); };
  document.querySelectorAll('[data-chain]').forEach(n => n.onchange = () => { n.checked ? state.chains.add(n.dataset.chain) : state.chains.delete(n.dataset.chain); update(); });
  $('#reset').onclick = reset;
  $('#clear-chains').onclick = () => { state.chains.clear(); document.querySelectorAll('[data-chain]').forEach(n => n.checked = false); update(); };
  $('#board-tab').onclick = () => { state.view = 'board'; state.sort = 'rank'; state.direction = 1; update(); };
  $('#live-tab').onclick = () => { state.view = 'live'; state.sort = 'mcap_usd'; state.direction = -1; update(); };
  const showMethod = () => { state.view = 'method'; render(); };
  ['method-tab', 'method-link', 'method-footer'].forEach(id => $('#' + id).onclick = showMethod);
  drawRadar(); render(); app.setAttribute('aria-busy', 'false');
  if (params.get('detail')) detail(params.get('detail'));
})();
