// Public market data only. A quote never confers trading authority.
export const STREAM_URL = 'wss://ws-feed.exchange.coinbase.com';
export const PRODUCTS = ['BTC-USD', 'ETH-USD'];
export function parseTick(raw, now = Date.now(), previous = null) {
  if (raw?.type !== 'ticker' || !PRODUCTS.includes(raw.product_id)) return null;
  const price = Number(raw.price), at = Date.parse(raw.time), sequence = Number(raw.sequence);
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(at) || at > now + 5000 || !Number.isSafeInteger(sequence) || sequence < 0) return null;
  if (previous && (at < Date.parse(previous.at) || sequence <= previous.sequence)) return null;
  const open = Number(raw.open_24h);
  return { product: raw.product_id, price, at: new Date(at).toISOString(), receivedAt: now, sequence,
    change24h: Number.isFinite(open) && open > 0 ? (price / open - 1) * 100 : null };
}
export function quoteState(tick, connected, now = Date.now()) {
  if (!tick) return connected ? 'Waiting for trade' : 'Connecting';
  if (now - Date.parse(tick.at) > 30000 || now - tick.receivedAt > 30000) return 'Stale';
  return connected ? 'Live' : 'Disconnected';
}
export function createPriceStream({ onChange = () => {}, WebSocketClass = globalThis.WebSocket } = {}) {
  const quotes = {}, points = {};
  let socket, connected = false, stopped = false, retry, attempts = 0, lastMessageAt = 0, started = false;
  const snapshot = () => ({ connected, quotes, points, lastMessageAt });
  function connect() {
    if (stopped || !WebSocketClass) return;
    connected = false; onChange(snapshot());
    try { socket = new WebSocketClass(STREAM_URL); } catch { schedule(); return; }
    const active = socket;
    active.onopen = () => {
      if (active !== socket || stopped) return;
      connected = true; attempts = 0; lastMessageAt = Date.now();
      active.send(JSON.stringify({ type: 'subscribe', product_ids: PRODUCTS, channels: ['ticker', 'heartbeat'] }));
      onChange(snapshot());
    };
    active.onmessage = event => {
      if (active !== socket || stopped) return;
      lastMessageAt = Date.now();
      let raw; try { raw = JSON.parse(event.data); } catch { return; }
      const tick = parseTick(raw, Date.now(), quotes[raw.product_id]);
      if (!tick) return;
      quotes[tick.product] = tick;
      const bucket = Math.floor(Date.parse(tick.at) / 5000);
      const series = points[tick.product] ||= [];
      if (series.at(-1)?.bucket === bucket) series[series.length - 1] = { bucket, value: tick.price };
      else series.push({ bucket, value: tick.price });
      if (series.length > 90) series.shift();
      onChange(snapshot());
    };
    active.onclose = () => { if (active !== socket || stopped) return; connected = false; onChange(snapshot()); schedule(); };
    active.onerror = () => { connected = false; onChange(snapshot()); active.close(); };
  }
  function schedule() { clearTimeout(retry); if (!stopped) retry = setTimeout(connect, Math.min(30000, 1000 * 2 ** attempts++)); }
  const watchdog = setInterval(() => {
    if (connected && Date.now() - lastMessageAt > 20000) socket?.close();
    if (started) onChange(snapshot());
  }, 1000);
  return {
    start() { if (started) return; started = true; connect(); }, snapshot,
    stop() { stopped = true; clearInterval(watchdog); clearTimeout(retry); socket?.close(); }
  };
}
