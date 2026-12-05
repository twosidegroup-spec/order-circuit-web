import * as React from "react";
import { api, taka, timeOf, type AnalyticsDay } from "../api";
import { useLoad, Loading, ErrorState, orderBucket, bucketPill } from "../ui";

/* Small inline icons for the stat-card orbs (lucide path data, no library). */
function TileIcon({ d, color }: { d: React.ReactNode; color: string }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {d}
    </svg>
  );
}
const I = {
  trending: (
    <>
      <path d="M16 7h6v6" />
      <path d="m22 7-8.5 8.5-5-5L2 17" />
    </>
  ),
  clipboard: (
    <>
      <rect x="8" y="2" width="8" height="4" rx="1" />
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <path d="M12 11h4" />
      <path d="M12 16h4" />
      <path d="M8 11h.01" />
      <path d="M8 16h.01" />
    </>
  ),
  truck: (
    <>
      <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
      <path d="M15 18H9" />
      <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
      <circle cx="17" cy="18" r="2" />
      <circle cx="7" cy="18" r="2" />
    </>
  ),
  bag: (
    <>
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
      <path d="M3 6h18" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </>
  ),
  packageX: (
    <>
      <path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" />
      <path d="M12 22V12" />
      <path d="m3.3 7 7.7 4.73a2 2 0 0 0 2 0L20.7 7" />
      <path d="m7.5 4.27 9 5.15" />
    </>
  ),
};

/* ------------------------------------------------------------------ */
/* Small data-visuals — every shape below is drawn from the real       */
/* analytics series / orders list passed in. Nothing is decorative:    */
/* a flat visual always means the underlying numbers are flat/zero.    */
/* ------------------------------------------------------------------ */

function smoothPath(p: { x: number; y: number }[]): string {
  if (p.length < 2) return "";
  let d = `M ${p[0].x.toFixed(1)},${p[0].y.toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

/** Soft area curve (ShopWave mini-chart): smooth line + gradient fill. */
function AreaCurve({
  values,
  color,
  id,
}: {
  values: number[];
  color: string;
  id: string;
}) {
  const w = 100;
  const h = 46;
  const min = Math.min(0, ...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => ({
    x: values.length > 1 ? (i * w) / (values.length - 1) : w / 2,
    y: 7 + (1 - (v - min) / span) * (h - 15),
  }));
  const line = smoothPath(pts);
  const last = pts[pts.length - 1];
  return (
    <svg
      className="sc-curve"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".38" />
          <stop offset="1" stopColor={color} stopOpacity=".03" />
        </linearGradient>
        <linearGradient id={`${id}-fade`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".16" stopColor="#fff" stopOpacity="1" />
          <stop offset=".84" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity=".3" />
        </linearGradient>
        <mask id={`${id}-m`}>
          <rect width={w} height={h} fill={`url(#${id}-fade)`} />
        </mask>
      </defs>
      <path d={`${line} L ${w},${h} L 0,${h} Z`} fill={`url(#${id})`} stroke="none" mask={`url(#${id}-m)`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="2.6"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      {last && (
        <circle cx={last.x - 2} cy={last.y} r="3.2" fill={color} stroke="#fff" strokeWidth="1.6" />
      )}
    </svg>
  );
}

/** Mini donut of today's orders by real status bucket. */
function StatusDonut({
  segs,
}: {
  segs: { frac: number; color: string }[];
}) {
  const r = 25;
  const c = 2 * Math.PI * r;
  const live = segs.filter((s) => s.frac > 0);
  let acc = 0;
  return (
    <div className="sc-donut">
      <svg width="62" height="62" viewBox="0 0 62 62" aria-hidden="true">
        <circle cx="31" cy="31" r={r} fill="none" stroke="rgba(120,165,195,.16)" strokeWidth="9" />
        {live.map((s, i) => {
          const start = acc;
          acc += s.frac;
          const gap = live.length > 1 ? 3 : 0;
          const len = Math.max(0, s.frac * c - gap);
          return (
            <circle
              key={i}
              cx="31"
              cy="31"
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth="9"
              strokeDasharray={`${len.toFixed(1)} ${(c - len).toFixed(1)}`}
              strokeDashoffset={(c * (0.25 - start)).toFixed(1)}
            />
          );
        })}
      </svg>
      <span className="sc-donut-ico">
        <TileIcon d={I.clipboard} color="#1D415A" />
      </span>
    </div>
  );
}

/** Small bars of low-stock products' remaining stock (amber card). */
function StockBars({ stocks }: { stocks: number[] }) {
  const vals = (stocks.length ? stocks : [0, 0, 0, 0, 0]).slice(0, 7);
  const max = Math.max(...vals, 1);
  return (
    <div className="sc-stockbars" aria-hidden="true">
      {vals.map((v, i) => (
        <span
          key={i}
          className={v === 0 ? "zero" : ""}
          style={{ height: `${Math.max(14, (v / max) * 100)}%` }}
        />
      ))}
    </div>
  );
}

/** Layered soft wave along a stat card's bottom edge, in the card tint. */
function Wave({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 200 48" preserveAspectRatio="none" aria-hidden="true">
      <path
        d="M0,24 C30,12 58,34 88,25 C118,16 142,32 172,23 C186,19 194,21 200,19 L200,48 L0,48 Z"
        fill={color}
        opacity=".11"
      />
      <path
        d="M0,33 C34,23 62,40 96,32 C126,25 152,38 200,29 L200,48 L0,48 Z"
        fill={color}
        opacity=".17"
      />
    </svg>
  );
}

interface Tint {
  wash: string;
  wave: string;
  pillBg: string;
  pillFg: string;
}

function StatCard({
  tint,
  orbCls,
  icon,
  label,
  pill,
  value,
  sub,
  visual,
  wide,
}: {
  tint: Tint;
  orbCls: string;
  icon: React.ReactNode;
  label: string;
  pill: string;
  value: React.ReactNode;
  sub: string;
  visual: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className={`card scard${wide ? " wide" : ""}`}
      style={{ "--wash": tint.wash } as React.CSSProperties}
    >
      <div className="sc-wave">
        <Wave color={tint.wave} />
      </div>
      <div className="sc-head">
        <span className={`tile ${orbCls}`}>{icon}</span>
        <span className="sc-label">{label}</span>
        <span
          className="pill sc-pill"
          style={{ background: tint.pillBg, color: tint.pillFg }}
        >
          {pill}
        </span>
      </div>
      <div className="sc-foot">
        <div className="sc-val">
          <div className="sc-num">{value}</div>
          <div className="sc-sub">{sub}</div>
        </div>
        <div className="sc-vis">{visual}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

const fmtKey = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export default function Home({
  shopName,
  onSeeAll,
  onOpenOrder,
  onAvatar,
}: {
  shopName: string;
  onSeeAll: () => void;
  onOpenOrder: (id: number) => void;
  onAvatar: () => void;
}) {
  const { data, error, loading, reload } = useLoad(async () => {
    const [analytics, orders, products, deliveries] = await Promise.all([
      api.analytics(30),
      api.orders(),
      api.products(),
      api.deliveries(),
    ]);
    return { analytics, orders, products, deliveries };
  });

  if (loading) return <div className="page"><Loading text="Loading your shop…" /></div>;
  if (error || !data)
    return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;

  const { analytics, orders, products, deliveries } = data;
  const t = analytics.today;
  const series = analytics.series ?? [];
  const byDate = new Map<string, AnalyticsDay>(series.map((d) => [d.date, d]));

  /* The last 7 days ending today, from the real series. A day missing
     from the series reads as that day's recorded zeros — except today
     itself, which falls back to the analytics "today" block. */
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(t.date + "T00:00:00");
    d.setDate(d.getDate() - (6 - i));
    const key = fmtKey(d);
    const e = byDate.get(key);
    const isToday = key === t.date;
    return {
      key,
      dayNum: d.getDate(),
      revenue: e?.revenue_taka ?? (isToday ? t.revenue_taka : 0),
      profit: e?.profit_taka ?? (isToday ? t.profit_taka : 0),
      items: e?.items_sold ?? (isToday ? t.items_sold : 0),
      deliveries: e?.deliveries_completed ?? (isToday ? t.deliveries_completed : 0),
    };
  });

  const revToday = t.revenue_taka;
  const rev7Total = last7.reduce((s, d) => s + d.revenue, 0);
  const ringShare = rev7Total > 0 ? revToday / rev7Total : 0;
  const ringPct = Math.round(ringShare * 100);
  const barMax = Math.max(...last7.map((d) => d.revenue), 1);

  /* Hero ring geometry */
  const RR = 60;
  const RC = 2 * Math.PI * RR;

  /* Today's orders by real status bucket — for the Orders donut. */
  const delByOrder = new Map(deliveries.map((d) => [d.order_id, d]));
  const todayOrders = orders.filter(
    (o) => o.created_at && o.created_at.slice(0, 10) === t.date
  );
  const bucketCount = { done: 0, sent: 0, fresh: 0, flagged: 0 };
  for (const o of todayOrders) {
    const b = orderBucket(o, delByOrder.get(o.id));
    if (b === "done") bucketCount.done++;
    else if (b === "sent") bucketCount.sent++;
    else if (b === "flagged") bucketCount.flagged++;
    else bucketCount.fresh++;
  }
  const bucketTotal =
    bucketCount.done + bucketCount.sent + bucketCount.fresh + bucketCount.flagged;
  const donutSegs =
    bucketTotal > 0
      ? [
          { frac: bucketCount.done / bucketTotal, color: "#34B36B" },
          { frac: bucketCount.sent / bucketTotal, color: "#2B7FC4" },
          { frac: bucketCount.fresh / bucketTotal, color: "#E8A33D" },
          { frac: bucketCount.flagged / bucketTotal, color: "#E5484D" },
        ]
      : [];

  const stockOutList = products.filter((p) => p.stock === 0);
  const stockOut = stockOutList.length;
  const lowStockStocks = products
    .filter((p) => p.low_stock)
    .map((p) => p.stock)
    .sort((a, b) => a - b);

  const recent = [...orders]
    .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))
    .slice(0, 5);

  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const initial = (shopName.trim()[0] ?? "S").toUpperCase();

  return (
    <div className="page">
      <div className="greet">{greet}</div>
      <div className="shoprow">
        <div className="shop">{shopName}</div>
        <button className="avatar" onClick={onAvatar} aria-label="Shop settings">
          {initial}
        </button>
      </div>

      {/* HERO — revenue ring + last-7-days bars (fitness-dashboard layout) */}
      <div className="card hero">
        <div className="hero-top">
          <span className="hero-pill">
            <span className="hero-dot" />
            <span className="hero-shop">{shopName}</span>
          </span>
          <span className="hero-pill">Last 7 days</span>
        </div>
        <div className="hero-main">
          <div className="hero-ringwrap">
            <svg width="140" height="140" viewBox="0 0 140 140" aria-hidden="true">
              <defs>
                <linearGradient id="heroRingGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#7CC0EE" />
                  <stop offset=".55" stopColor="#2B7FC4" />
                  <stop offset="1" stopColor="#1E8FA8" />
                </linearGradient>
              </defs>
              <circle cx="70" cy="70" r={RR} fill="none" stroke="rgba(43,127,196,.13)" strokeWidth="13" />
              {ringShare > 0.004 && (
                <circle
                  cx="70"
                  cy="70"
                  r={RR}
                  fill="none"
                  stroke="url(#heroRingGrad)"
                  strokeWidth="13"
                  strokeLinecap="round"
                  strokeDasharray={`${(Math.min(1, ringShare) * RC).toFixed(1)} ${RC.toFixed(1)}`}
                  transform="rotate(-90 70 70)"
                />
              )}
            </svg>
            <div className="hero-centre">
              <div className="hero-amt">{taka(revToday)}</div>
              <div className="hero-lab">Revenue Today</div>
              <span className="hero-share">{ringPct}%</span>
            </div>
          </div>
          <div className="hero-div" />
          <div className="hero-right">
            <div className="hero-bubble-row">
              <span className="hero-bubble">{taka(revToday)}</span>
            </div>
            <div className="hero-bars">
              {last7.map((d, i) => (
                <span
                  key={d.key}
                  className={`hbar${i === 6 ? " today" : ""}`}
                  style={{ height: `${Math.max(7, (d.revenue / barMax) * 100)}%` }}
                />
              ))}
            </div>
            <div className="hero-labels">
              {last7.map((d) => (
                <span key={d.key}>{d.dayNum}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* GRID — tinted glass stat cards */}
      <div className="scards">
        <StatCard
          tint={{ wash: "rgba(250,196,120,.30)", wave: "#F0A13E", pillBg: "#FDEBD3", pillFg: "#96660F" }}
          orbCls="t-orange"
          icon={<TileIcon d={I.trending} color="#B45F06" />}
          label="Profit"
          pill={t.profit_partial ? "Partial" : "Today"}
          value={taka(t.profit_taka)}
          sub="today"
          visual={<AreaCurve values={last7.map((d) => d.profit)} color="#EE8F2C" id="curveProfit" />}
        />
        <StatCard
          tint={{ wash: "rgba(150,225,180,.32)", wave: "#3FB96F", pillBg: "#D9F3E0", pillFg: "#177245" }}
          orbCls="t-green"
          icon={<TileIcon d={I.clipboard} color="#177245" />}
          label="Orders Today"
          pill="Today"
          value={t.orders_today}
          sub="today"
          visual={<StatusDonut segs={donutSegs} />}
        />
        <StatCard
          tint={{ wash: "rgba(150,205,245,.32)", wave: "#4A9BD8", pillBg: "#DCE9FD", pillFg: "#2456B8" }}
          orbCls="t-sky"
          icon={<TileIcon d={I.truck} color="#1D6FB8" />}
          label="Deliveries Done"
          pill="Today"
          value={t.deliveries_completed}
          sub="today"
          visual={<AreaCurve values={last7.map((d) => d.deliveries)} color="#2B7FC4" id="curveDeliv" />}
        />
        <StatCard
          tint={{ wash: "rgba(200,185,250,.32)", wave: "#8B6FE8", pillBg: "#E7E1FD", pillFg: "#5B3ED6" }}
          orbCls="t-violet"
          icon={<TileIcon d={I.bag} color="#5B3ED6" />}
          label="Items Sold"
          pill="Today"
          value={t.items_sold}
          sub="today"
          visual={<AreaCurve values={last7.map((d) => d.items)} color="#7A5AE0" id="curveItems" />}
        />
      </div>

      {/* STOCK OUT — full width */}
      <StatCard
        wide
        tint={
          stockOut > 0
            ? { wash: "rgba(246,205,130,.32)", wave: "#E5A83E", pillBg: "#FBE7C6", pillFg: "#96660F" }
            : { wash: "rgba(246,205,130,.32)", wave: "#E5A83E", pillBg: "#D9F3E0", pillFg: "#177245" }
        }
        orbCls="t-amber"
        icon={<TileIcon d={I.packageX} color="#96660F" />}
        label="Stock Out Products"
        pill={stockOut > 0 ? "Low stock" : "All stocked"}
        value={stockOut}
        sub="products out of stock"
        visual={<StockBars stocks={lowStockStocks} />}
      />

      <div className="secrow">
        <h2>Recent Orders</h2>
        <button className="link" onClick={onSeeAll}>See all</button>
      </div>
      <div className="card orders-card">
        {recent.length === 0 ? (
          <div className="empty">
            No orders yet. Orders arrive through your public order page and channels — or add one from the Orders tab.
          </div>
        ) : (
          recent.map((o) => {
            const pill = bucketPill(orderBucket(o, delByOrder.get(o.id)));
            return (
              <button key={o.id} className="orow" onClick={() => onOpenOrder(o.id)}>
                <div>
                  <div className="nm">{o.customer_name || "Customer"}</div>
                  <div className="meta">
                    #{o.id} · {timeOf(o.created_at)}
                    {o.status === "FLAGGED" && o.flag_reason ? ` · ${o.flag_reason}` : ""}
                  </div>
                </div>
                <div className="right">
                  <div className="amt">{taka(o.total_taka)}</div>
                  <span className={pill.cls}>{pill.label}</span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
