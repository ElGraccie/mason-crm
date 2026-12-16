/* Mason CRM — ранкова зводка.
   Один і той самий код рахує зводку на сайті (кнопка «Що прийде зараз»)
   і в GitHub Actions (щоранку). Нічого не надсилає сам — лише складає текст. */
(function (root) {
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.').replace(/\s/g, '')); return isFinite(n) ? n : 0 };
  const money = v => Math.round(v).toLocaleString('uk-UA').replace(/ /g, ' ') + ' ₴';
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const plur = (n, a, b, c) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c };
  const normS = x => String(x ?? '').trim().toUpperCase().replace(',', '.');
  const qtyOf = s => Math.max(1, num(s.qty) || 1);
  const saleSum = s => num(s.price) * qtyOf(s);
  const isPaid = s => s.paidAll !== undefined ? !!s.paidAll : (s.pay === 'full' || s.status === 'done');
  const received = s => s.status === 'ret' ? 0 : isPaid(s) ? saleSum(s) : (s.pay === 'pre' && s.prepaid ? Math.min(100, saleSum(s)) : 0);
  const waiting = s => s.status === 'ret' ? 0 : Math.max(0, saleSum(s) - received(s));
  const saleSz = s => Array.isArray(s.sz) && s.sz.length ? s.sz : [{ s: s.size || '', q: qtyOf(s) }];
  const sizesOf = p => Array.isArray(p.sizes) && p.sizes.length ? p.sizes : [{ s: p.size && p.size !== '—' ? p.size : '', q: num(p.qty) }];
  function sizeRows(D, p) {
    const ss = sizesOf(p), m = {}; ss.forEach(x => m[normS(x.s)] = 0);
    for (const s of D.sales || []) {
      if (s.productId !== p.id || s.status === 'ret') continue;
      for (const z of saleSz(s)) { const k = normS(z.s), q = num(z.q); if (k in m) m[k] += q; else if (ss.length === 1) m[normS(ss[0].s)] += q }
    }
    return ss.map(x => ({ s: x.s, left: num(x.q) - (m[normS(x.s)] || 0) }));
  }
  function addDays(iso, d) { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + d); return t.toISOString().slice(0, 10) }

  function build(D, today) {
    const L = [], prods = new Map((D.products || []).map(p => [p.id, p]));
    const pname = id => { const p = prods.get(id); return p ? p.name : '' };
    const sales = D.sales || [];

    const ship = sales.filter(s => s.status === 'new');
    if (ship.length) L.push(`📦 <b>Відправити ${ship.length} ${plur(ship.length, 'посилку', 'посилки', 'посилок')}</b>\n` +
      ship.slice(0, 6).map(s => `   • ${esc(s.client || 'без імені')}${s.productId || s.item ? ' — ' + esc(pname(s.productId) || s.item) : ''}${s.size ? ' ' + esc(s.size) : ''}`).join('\n') + (ship.length > 6 ? '\n   …' : ''));

    const arrived = (D.purchases || []).filter(p => p.status === 'arrived' && !p.stocked);
    if (arrived.length) L.push(`🚚 <b>Приїхало — додай на склад:</b> ${arrived.map(p => esc(p.title || 'посилка')).join(', ')}`);

    const holds = (D.holds || []).filter(h => (h.until || '9999') <= today);
    if (holds.length) L.push(`🔒 <b>Броні:</b>\n` + holds.map(h => `   • ${esc(h.client || 'без імені')} — ${esc(pname(h.productId))}${h.s ? ' ' + esc(h.s) : ''} (${h.until < today ? 'згоріла' : 'сьогодні останній день'})`).join('\n'));

    const W = sales.filter(s => waiting(s) > 0);
    if (W.length) L.push(`💰 <b>Чекаємо ${money(W.reduce((a, s) => a + waiting(s), 0))}</b> — ${W.length} ${plur(W.length, 'продаж', 'продажі', 'продажів')}`);

    const low = [];
    for (const p of D.products || []) { if (p.noRe) continue; for (const r of sizeRows(D, p)) if (r.left === 1) low.push(p.name + (r.s ? ' ' + r.s : '')) }
    if (low.length) L.push(`📉 <b>Остання штука:</b> ${esc(low.slice(0, 5).join(', '))}${low.length > 5 ? '…' : ''}`);

    const y = addDays(today, -1);
    const ys = sales.filter(s => s.status !== 'ret' && s.date === y);
    const yLine = ys.length ? `📊 Вчора: ${ys.length} ${plur(ys.length, 'продаж', 'продажі', 'продажів')} на ${money(ys.reduce((a, s) => a + saleSum(s), 0))}` : '';

    if (!L.length && !yLine) return '';
    const d = new Date(today + 'T12:00:00Z').toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    return `☀️ <b>Доброго ранку!</b> ${esc(d)}\n\n` + (L.length ? L.join('\n\n') : '✅ Термінового нічого') + (yLine ? '\n\n' + yLine : '');
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = build;
  else root.mcrmMorning = build;
})(typeof self !== 'undefined' ? self : this);
