/* Scope model v1: shared verbatim at runtime by Node and the static browser.
 * Calibration: positive mcap/TVL of live records except CEX. Global anchor G is
 * their median. For category c: n observations, raw median R; weight w=n/(n+5).
 * A=clamp(w*R+(1-w)*G,G/4,4*G); n=0 uses G. No hand-set category multiples.
 * Base dollars = TVL*A. Growth = 1+0.35*tanh(clamp(change_7d,-80,200)/50);
 * null growth is exactly 1 (unreported, no penalty). Age = max(0,floor((as_of
 * - listed_at)/86400000)), UTC midnight. Maturity = 1+0.40*min(age,1460)/1460
 * *min(log1p(TVL/5000000)/log1p(1000000000/5000000),1); null age uses 1.
 * Breadth = 1+0.08*log2(clamp(unique chain count,1,8)). Value = clamp(round(
 * Base*Growth*Maturity*Breadth),1,100000000000000). Multipliers are not rounded
 * before computing the integer value. All ties resolve by slug code-unit order.
 * Age is a listing-history proxy, not proof of token absence throughout history.
 * This is conditional protocol market-cap valuation, not FDV, personal payout,
 * a launch probability, or a statement that a rewards program exists.
 */
(function (global) {
  'use strict';
  const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const median = xs => {
    const x = xs.slice().sort((a, b) => a - b), n = x.length;
    return n ? n % 2 ? x[(n - 1) / 2] : (x[n / 2 - 1] + x[n / 2]) / 2 : null;
  };
  const preToken = p => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
  function ageDays(asOf, listed) {
    if (listed === null) return null;
    const delta = Date.parse(asOf + 'T00:00:00Z') - Date.parse(listed + 'T00:00:00Z');
    return Number.isFinite(delta) ? Math.max(0, Math.floor(delta / 86400000)) : null;
  }
  function calibrate(protocols) {
    const groups = new Map(), ratios = [];
    for (const p of protocols.slice().sort((a, b) => cmp(a.slug, b.slug))) {
      if (preToken(p) || p.category === 'CEX' || !(p.mcap_usd > 0) || !(p.tvl_usd > 0)) continue;
      const ratio = p.mcap_usd / p.tvl_usd;
      ratios.push(ratio);
      const key = p.category || 'Unclassified';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(ratio);
    }
    const globalMedian = median(ratios);
    // A snapshot without comparables cannot support this valuation; do not invent an anchor.
    if (!(globalMedian > 0)) throw Error('No positive traded market-cap comparables');
    const categories = {};
    for (const key of [...new Set(protocols.map(p => p.category || 'Unclassified'))].sort(cmp)) {
      const observations = groups.get(key) || [], n = observations.length;
      const raw = median(observations), weight = n / (n + 5);
      categories[key] = { n, median: raw, weight,
        anchor: clamp(weight * (raw ?? globalMedian) + (1 - weight) * globalMedian, globalMedian / 4, globalMedian * 4) };
    }
    return { global: globalMedian, sample: ratios.length, categories };
  }
  function score(p, asOf, calibration) {
    const a = ageDays(asOf, p.listed_at), c = calibration.categories[p.category || 'Unclassified'];
    const growth = p.change_7d === null ? 1 : 1 + 0.35 * Math.tanh(clamp(p.change_7d, -80, 200) / 50);
    const scale = Math.min(Math.log1p(p.tvl_usd / 5000000) / Math.log1p(1000000000 / 5000000), 1);
    const maturity = a === null ? 1 : 1 + 0.40 * Math.min(a, 1460) / 1460 * scale;
    const breadth = 1 + 0.08 * Math.log2(clamp(new Set(p.chains).size, 1, 8));
    const base = p.tvl_usd * c.anchor;
    return { age_days: a, implied_value_usd: clamp(Math.round(base * growth * maturity * breadth), 1, 1e14),
      model: { base_multiplier: c.anchor, base_usd: base, growth_multiplier: growth,
        maturity_multiplier: maturity, chain_multiplier: breadth, category_n: c.n,
        category_median: c.median, category_weight: c.weight, size_weight: scale } };
  }
  function budget(p, age) {
    return { capital: p.tvl_usd >= 1e9 ? 200 : p.tvl_usd >= 1e8 ? 100 : 50,
      days: age === null ? 30 : age < 180 ? 45 : age < 730 ? 30 : 14,
      chain: [...new Set(p.chains)].sort(cmp)[0] || 'the recorded native chain' };
  }
  function actions(p, capital) {
    const c = (p.category || '').toLowerCase();
    if (/uncollateralized/.test(c)) return ['Read borrower eligibility and default terms; supply only to an eligible, redeemable credit pool', 'Inspect borrower repayments and delinquency; do not add capital if the credit report is missing'];
    if (/lend|cdp|collateral/.test(c)) return ['Supply supported low-volatility collateral; if borrowing is enabled, borrow at most 20% of collateral value', 'Inspect utilization and health factor; repay the small test borrow before withdrawing a small collateral sample'];
    if (/dex|liquidity/.test(c)) return ['Swap $10 of supported assets with a 0.5% slippage cap, then add the remaining budget to a balanced liquid pool', 'Inspect pool depth and divergence; remove $5 of liquidity to test exit, then record received assets'];
    if (/bridge/.test(c)) return ['Preview the source and destination fees; bridge $10 to a second supported recorded chain and verify arrival before using the remaining budget', 'Verify destination balance and finality; quote a $5 return transfer and stop if fees exceed the test amount'];
    if (/stak|restak/.test(c)) return ['Inspect validator, slashing and unbonding terms; stake a supported native asset and record the receipt units', 'Check validator status and rewards; preview the smallest permitted unstake and record the queue delay'];
    if (/derivative|perpetual|basis|options/.test(c)) return ['Deposit supported margin; open a $10 notional position at no more than 1x leverage after checking funding and liquidation distance', 'Close the small test position with a reduce-only order; inspect fees and withdraw $5 of available margin'];
    if (/prediction/.test(c)) return ['Read settlement criteria and liquidity; fund a $5 position in one eligible market, keeping the rest of the budget uncommitted', 'Review resolution evidence and the bid; cancel unfilled orders and quote an exit before adding any exposure'];
    if (/rwa/.test(c)) return ['Check residency, investor eligibility, minimum subscription and redemption windows; subscribe only if eligible and the minimum fits the budget', 'Inspect the latest attestation and redemption queue; request the smallest permitted redemption if terms allow'];
    if (/insurance/.test(c)) return ['Read covered events and exclusions; quote a short policy and buy only if the premium fits the budget', 'Record coverage expiry and claim evidence requirements; check policy status before renewing'];
    if (/payment|chain|privacy|card/.test(c)) return ['Inspect supported native assets and fees; make a $5 transfer between addresses you control and verify the receipt', 'Inspect settlement and balance; transfer a small sample back and reconcile the two receipts'];
    if (/governance/.test(c)) return ['Read the incentive epoch and eligible staking rules; lock only if the unlock date fits the planned holding window', 'Inspect vote weight and unlock conditions; record the epoch receipt and test the available withdrawal preview'];
    if (/stable/.test(c)) return ['Read collateral, peg and redemption terms; mint or deposit a supported stable asset with a $5 redemption test', 'Inspect peg deviation and redemption fees; stop adding funds if the quoted redemption exceeds 1% loss'];
    return ['Inspect vault assets, manager powers, withdrawal queue and fees; deposit a supported asset and record share units', 'Check share price and liquidity; redeem a $5 sample and reconcile received assets against the withdrawal preview'];
  }
  function farm(p, age) {
    const b = budget(p, age), a = actions(p, b.capital);
    const risk = /rwa|insurance|uncollateralized/i.test(p.category || '');
    return [
      `Use a fresh wallet for ${p.name} on ${b.chain}; keep recovery material offline, verify the official interface and spender, and cap approvals to the test amount. Cost: $0 setup; reserve up to $10 native gas. Time: 8 minutes.`,
      `${a[0]} at ${p.name} on ${b.chain}. Cost: up to $${b.capital} principal at risk plus $10 fees; skip if minimums exceed this budget. Time: 20 minutes${risk ? ', plus any eligibility review' : ''}.`,
      `${a[1]}. Cost: up to $5 fees and spread; test capital comes from the same $${b.capital} budget. Time: 12 minutes, reviewed weekly.`,
      `Keep only the verified position for ${b.days} days; inspect balances weekly, schedule the unlock and exit if risk terms change. Holding time is a planning rule, not a qualification promise. Cost: up to $${b.capital} remains exposed; reserve $10 exit fees. Time: ${b.days} days plus 5 minutes weekly.`,
      `Open ${p.name}'s official points or rewards page if one exists; match the wallet, chain, epoch and eligibility before signing. The snapshot verifies no rewards program; if absent, record unverified and skip reward-driven spending. Cost: $0 to check. Time: 8 minutes.`,
      `Write a farm log for ${p.name}: wallet label, ${b.chain}, transaction IDs, principal, fees, share units, review date and exit conditions. Revoke unused approvals after unwinding. Cost: $0 logging; reserve $3 revocation gas. Time: 8 minutes plus the recorded exit queue.`,
    ];
  }
  function eligibleEarly(p, floor) {
    return preToken(p) && p.tvl_usd < floor &&
      !['CEX', 'Canonical Bridge', 'Anchor BTC', 'Decentralized BTC', 'Restaked BTC'].includes(p.category) &&
      !/\b(wrapped|staked|staking)\b|\s[Vv]?\d+(\.\d+)*$/i.test(p.name);
  }
  function build(s) {
    const calibration = calibrate(s.protocols), watch = new Set(s.watchlist);
    const scored = s.protocols.filter(preToken).map(p => ({ ...p, ...score(p, s.as_of, calibration), watchlist: watch.has(p.slug) }));
    const order = (a, b) => b.implied_value_usd - a.implied_value_usd || cmp(a.slug, b.slug);
    const early = scored.filter(p => !watch.has(p.slug) && eligibleEarly(p, s.floor_usd)).sort(order).slice(0, Math.max(160, 200 - watch.size));
    const board = [...scored.filter(p => watch.has(p.slug)), ...early].sort(order).map((p, i) => ({ ...p, rank: i + 1, token_status: 'records no token', farm_steps: farm(p, p.age_days) }));
    const live = s.protocols.filter(p => !preToken(p)).sort((a, b) => (b.mcap_usd ?? -1) - (a.mcap_usd ?? -1) || cmp(a.slug, b.slug))
      .map(p => ({ ...p, age_days: ageDays(s.as_of, p.listed_at), token_status: 'token recorded', farm_steps: farm(p, ageDays(s.as_of, p.listed_at)) }));
    return { board, live, calibration, eligible: scored.length, early_count: early.length };
  }
  global.ScopeEngine = Object.freeze({ build, preToken, calibrate, score, ageDays, farm, budget, cmp });
})(globalThis);
