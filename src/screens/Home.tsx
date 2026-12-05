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

/* Entrance stagger (T-17): each rising block carries its delay in --d. */
const dly = (ms: number) => ({ "--d": `${ms}ms` }) as React.CSSProperties;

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

/** Soft area curve: thin 2px stroke, fill ≤16% of one hue, small end dot.
    Quiet by design (glassmorphism-rules §6) — the number does the talking.
    Rendered inside the one shared visual box, 76×40 (T-10). */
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
          <stop offset="0" stopColor={color} stopOpacity=".16" />
          <stop offset="1" stopColor={color} stopOpacity=".02" />
        </linearGradient>
      </defs>
      <path d={`${line} L ${w},${h} L 0,${h} Z`} fill={`url(#${id})`} stroke="none" />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeOpacity=".8"
        strokeWidth="2"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      {last && (
        <circle cx={last.x - 2} cy={last.y} r="2.6" fill={color} stroke="#fff" strokeWidth="1.4" />
      )}
    </svg>
  );
}

/** Slim single-hue ring: share of today's orders already done.
    One blue family only (T-06), 40×40 in the shared visual box (T-10). */
function DoneRing({ done, total }: { done: number; total: number }) {
  const r = 17;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? done / total : 0;
  return (
    <svg className="done-ring" width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id="doneRingGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7CC0EE" />
          <stop offset=".55" stopColor="#2B7FC4" />
          <stop offset="1" stopColor="#2172B7" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r={r} fill="none" stroke="rgba(43,127,196,.13)" strokeWidth="5.5" />
      {frac > 0.01 && (
        <circle
          cx="20"
          cy="20"
          r={r}
          fill="none"
          stroke="url(#doneRingGrad)"
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeDasharray={`${(Math.min(1, frac) * c).toFixed(1)} ${c.toFixed(1)}`}
          transform="rotate(-90 20 20)"
        />
      )}
    </svg>
  );
}

/** Small bars of low-stock products' remaining stock. ALL amber —
    the stock card speaks one semantic colour (T-08). */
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

function StatCard({
  icon,
  label,
  pill,
  value,
  sub,
  visual,
  enter,
}: {
  icon: React.ReactNode;
  label: string;
  pill?: React.ReactNode;
  value: React.ReactNode;
  sub?: string;
  visual: React.ReactNode;
  enter?: number;
}) {
  return (
    <div className="card scard rise" style={enter !== undefined ? dly(enter) : undefined}>
      <div className="sc-head">
        <span className="tile">{icon}</span>
        <span className="sc-label">{label}</span>
        {pill}
      </div>
      <div className="sc-num">{value}</div>
      <div className="sc-foot">
        {/* T-04: a sub-line exists only when it carries real information. */}
        {sub ? <div className="sc-sub">{sub}</div> : <div className="sc-sub" />}
        <div className="sc-vis">{visual}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

/** Shape-matched skeleton for waits over 1s (T-19 / FIX 5): solid
    plates only, never a backdrop-filter, shimmer sweep 1.5s. */
function HomeSkeleton() {
  return (
    <div className="page home" aria-busy="true" aria-label="Loading your shop">
      <div className="skl-top">
        <div className="skl" style={{ padding: 0, background: "transparent", overflow: "visible" }}>
          <div className="bar s" style={{ width: 92 }} />
          <div className="bar t" style={{ width: 150, marginTop: 8 }} />
        </div>
        <div className="skl dot" style={{ width: 42, height: 42, padding: 0 }} />
      </div>
      <div className="skl skl-hero">
        <div className="bar" style={{ width: "42%" }} />
        <div className="skl-ring" />
        <div className="bar s" style={{ width: "30%", marginTop: 12 }} />
      </div>
      <div className="scards">
        {[0, 1, 2, 3].map((i) => (
          <div className="skl skl-stat" key={i}>
            <div className="dot" />
            <div className="bar" style={{ width: "55%" }} />
            <div className="bar t" style={{ width: "68%", marginTop: "auto" }} />
          </div>
        ))}
      </div>
      <div className="skl skl-orders">
        {[0, 1, 2].map((i) => (
          <div className="skl-row" key={i}>
            <div className="dot" />
            <div className="skl-grow">
              <div className="bar" style={{ width: "58%" }} />
              <div className="bar s" style={{ width: "38%", marginTop: 6 }} />
            </div>
            <div className="bar" style={{ width: 52 }} />
          </div>
        ))}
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
  onNeedsYou,
  onCod,
}: {
  shopName: string;
  onSeeAll: () => void;
  onOpenOrder: (id: number) => void;
  onAvatar: () => void;
  onNeedsYou?: () => void;
  onCod?: () => void;
}) {
  const { data, error, loading, reload } = useLoad(async () => {
    const [analytics, orders, products, deliveries, team] = await Promise.all([
      api.analytics(30),
      api.orders(),
      api.products(),
      api.deliveries(),
      /* The approvals count is real engine data; if that one call
         fails the strip simply stays hidden — never a guessed number. */
      api.teamStatus().catch(() => null),
    ]);
    return { analytics, orders, products, deliveries, team };
  });

  /* T-19 wait law: under 1s the spinner stays; past 1s the skeleton. */
  const [slow, setSlow] = React.useState(false);
  React.useEffect(() => {
    if (!loading) {
      setSlow(false);
      return;
    }
    const id = setTimeout(() => setSlow(true), 1000);
    return () => clearTimeout(id);
  }, [loading]);

  if (loading)
    return slow ? (
      <HomeSkeleton />
    ) : (
      <div className="page">
        <Loading text="Loading your shop…" />
      </div>
    );
  if (error || !data)
    return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;

  const { analytics, orders, products, deliveries, team } = data;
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
  const items7 = last7.reduce((s, d) => s + d.items, 0);
  const deliveries7 = last7.reduce((s, d) => s + d.deliveries, 0);

  /* Hero ring geometry — ONE hero visual, 148px (T-12) */
  const RR = 62;
  const RC = 2 * Math.PI * RR;

  /* Today's orders by real status bucket — for the Orders ring. */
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

  const stockOutList = products.filter((p) => p.stock === 0);
  const stockOut = stockOutList.length;
  const lowStockStocks = products
    .filter((p) => p.low_stock)
    .map((p) => p.stock)
    .sort((a, b) => a - b);
  /* "Running low" counts only products that still have stock — the
     stock-outs are already named by the strip's own headline count. */
  const runningLow = lowStockStocks.filter((s) => s > 0).length;

  /* "Needs you" facts (genre pass, R4.2): real counts only. COD to
     collect = cash on deliveries already moving (booked → delivered)
     whose COD has not been collected yet. */
  const pendingApprovals = team?.pending_approvals ?? 0;
  const codStatuses = new Set(["BOOKED", "HANDED_OVER", "IN_TRANSIT", "DELIVERED"]);
  const codDue = deliveries.filter(
    (d) => codStatuses.has(d.status) && !d.cod_collected && d.cod_amount_taka > 0
  );
  const codToCollect = codDue.reduce((s, d) => s + d.cod_amount_taka, 0);
  const showNeeds = pendingApprovals > 0 || codToCollect > 0;

  /* Honest sub-lines only (T-04) — no "today" filler anywhere. */
  const profitSub =
    revToday > 0 ? `${Math.round((t.profit_taka / revToday) * 100)}% of revenue` : undefined;
  const ordersSub =
    bucketTotal > 0 ? `${bucketCount.done} of ${bucketTotal} done` : undefined;

  const recent = [...orders]
    .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))
    .slice(0, 5);

  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const initial = (shopName.trim()[0] ?? "S").toUpperCase();

  return (
    <div className="page home screen-in">
      <div className="greet">{greet}</div>
      <div className="shoprow">
        <div className="shop">{shopName}</div>
        <button className="avatar" onClick={onAvatar} aria-label="Shop settings">
          {initial}
        </button>
      </div>

      {/* NEEDS YOU — tasks before metrics (genre law 15). Rendered only
          when a real count exists; each segment is a door. */}
      {showNeeds && (
        <div className="needs rise" style={dly(0)}>
          <span className="needs-lab">Needs you</span>
          <div className="needs-items">
            {pendingApprovals > 0 && (
              <button className="needs-seg" onClick={onNeedsYou}>
                <span className="needs-badge">{pendingApprovals}</span>
                <span>{pendingApprovals === 1 ? "approval waiting" : "approvals waiting"}</span>
              </button>
            )}
            {codToCollect > 0 && (
              <button className="needs-seg" onClick={onCod}>
                <span className="needs-amt">{taka(codToCollect)}</span>
                <span>COD to collect</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* HERO — the revenue ring is the ONE hero visual (T-12); its
          centre carries today's amount, the biggest type on screen
          (T-02), and the line under it names the ring's denominator. */}
      <div className="card hero rise" style={dly(60)}>
        <div className="hero-top">
          <span className="hero-cap">
            <span className="hero-shop">{shopName}</span>
          </span>
          <span className="hero-cap muted">Last 7 days</span>
        </div>
        <div className="hero-main">
          <div className="hero-ringwrap">
            <svg width="148" height="148" viewBox="0 0 148 148" aria-hidden="true">
              <defs>
                <linearGradient id="heroRingGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#7CC0EE" />
                  <stop offset=".55" stopColor="#2B7FC4" />
                  <stop offset="1" stopColor="#2172B7" />
                </linearGradient>
              </defs>
              <circle cx="74" cy="74" r={RR} fill="none" stroke="rgba(43,127,196,.12)" strokeWidth="12" />
              {ringShare > 0.004 && (
                <circle
                  cx="74"
                  cy="74"
                  r={RR}
                  fill="none"
                  stroke="url(#heroRingGrad)"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={`${(Math.min(1, ringShare) * RC).toFixed(1)} ${RC.toFixed(1)}`}
                  transform="rotate(-90 74 74)"
                />
              )}
            </svg>
            <div className="hero-centre">
              <div className="hero-amt">{taka(revToday)}</div>
              <div className="hero-lab">Revenue Today</div>
            </div>
          </div>
        </div>
        {rev7Total > 0 && (
          <div className="hero-sub">of {taka(rev7Total)} in the last 7 days</div>
        )}
      </div>

      {/* GRID — exactly four headline KPIs (genre budget). One calm
          glass system, one quiet visual per card in the shared 76×40
          box, sub-lines only where they carry real information. */}
      <div className="scards">
        <StatCard
          icon={<TileIcon d={I.trending} color="#1F639E" />}
          label="Profit"
          pill={t.profit_partial ? <span className="pill amber sc-pill">Partial</span> : undefined}
          value={taka(t.profit_taka)}
          sub={profitSub}
          visual={<AreaCurve values={last7.map((d) => d.profit)} color="#2B7FC4" id="curveProfit" />}
          enter={120}
        />
        <StatCard
          icon={<TileIcon d={I.clipboard} color="#1F639E" />}
          label="Orders Today"
          value={t.orders_today}
          sub={ordersSub}
          visual={<DoneRing done={bucketCount.done} total={bucketTotal} />}
          enter={170}
        />
        <StatCard
          icon={<TileIcon d={I.truck} color="#1F639E" />}
          label="Deliveries Done"
          value={t.deliveries_completed}
          sub={`7-day total ${deliveries7}`}
          visual={<AreaCurve values={last7.map((d) => d.deliveries)} color="#2B7FC4" id="curveDeliv" />}
          enter={220}
        />
        <StatCard
          icon={<TileIcon d={I.bag} color="#1F639E" />}
          label="Items Sold"
          value={t.items_sold}
          sub={`7-day total ${items7}`}
          visual={<AreaCurve values={last7.map((d) => d.items)} color="#2B7FC4" id="curveItems" />}
          enter={270}
        />
      </div>

      {/* STOCK OUT — demoted from a KPI card to an alert strip (genre
          pass); it exists only while stock-outs actually exist. */}
      {stockOut > 0 && (
        <div className="alert-strip rise" style={dly(320)}>
          <span className="tile">
            <TileIcon d={I.packageX} color="#96660F" />
          </span>
          <div className="as-main">
            <div className="as-label">Stock Out</div>
            <div className="as-sub">
              {stockOut} {stockOut === 1 ? "product" : "products"} out of stock
              {runningLow > 0 ? ` · ${runningLow} running low` : ""}
            </div>
          </div>
          <div className="as-num">{stockOut}</div>
          {lowStockStocks.length > 0 && (
            <div className="sc-vis">
              <StockBars stocks={lowStockStocks} />
            </div>
          )}
        </div>
      )}

      <div className="secrow rise" style={dly(340)}>
        <h2>Recent Orders</h2>
        <button className="link" onClick={onSeeAll}>See all</button>
      </div>
      {/* T-01 (the blocker): Recent Orders is ONE solid plate — no live
          blur, rows transparent inside it on hairlines. */}
      <div className="card orders-card rise" style={dly(380)}>
        {recent.length === 0 ? (
          <div className="empty">
            <span className="e-orb">
              <TileIcon d={I.clipboard} color="#1F639E" />
            </span>
            <h3>Orders will appear here</h3>
            <p>
              Orders from your public order page and channels land here
              automatically.
            </p>
            <button className="btn primary" onClick={onSeeAll}>
              Add an order
            </button>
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
