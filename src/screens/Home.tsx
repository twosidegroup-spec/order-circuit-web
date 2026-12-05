import * as React from "react";
import { api, taka, timeOf, type AnalyticsDay } from "../api";
import { useLoad, Loading, ErrorState, orderBucket, bucketPill } from "../ui";
import PeakChart from "../components/PeakChart";

/* Small inline icons for the KPI tiles (lucide path data, no library). */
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
  banknote: (
    <>
      <rect width="20" height="12" x="2" y="6" rx="2" />
      <circle cx="12" cy="12" r="2" />
      <path d="M6 12h.01M18 12h.01" />
    </>
  ),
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

function dayLabel(isoDate: string): string {
  const d = new Date(isoDate + "T00:00:00");
  if (isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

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

  const [period, setPeriod] = React.useState("Weekly");
  const chartWrapRef = React.useRef<HTMLDivElement>(null);
  const [chartW, setChartW] = React.useState(340);
  React.useEffect(() => {
    const el = chartWrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setChartW(Math.max(260, Math.min(420, el.clientWidth)));
    });
    ro.observe(el);
    setChartW(Math.max(260, Math.min(420, el.clientWidth)));
    return () => ro.disconnect();
  }, []);

  if (loading) return <div className="page"><Loading text="Loading your shop…" /></div>;
  if (error || !data)
    return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;

  const { analytics, orders, products, deliveries } = data;
  const t = analytics.today;
  const series: AnalyticsDay[] = analytics.series ?? [];

  // Revenue delta pill: today vs yesterday, both read from the real series.
  const byDate = new Map(series.map((d) => [d.date, d]));
  const todayEntry = byDate.get(t.date);
  const yDate = new Date(t.date + "T00:00:00");
  yDate.setDate(yDate.getDate() - 1);
  const yKey = yDate.toISOString().slice(0, 10);
  const yEntry = byDate.get(yKey);
  let deltaPill: React.ReactNode = null;
  if (todayEntry && yEntry && yEntry.revenue_taka > 0) {
    const pct = Math.round(((todayEntry.revenue_taka - yEntry.revenue_taka) / yEntry.revenue_taka) * 100);
    deltaPill = (
      <span className="pill" style={pct < 0 ? { background: "#FCE4EC", color: "#BE2A5B" } : undefined}>
        {pct >= 0 ? "▲" : "▼"} {Math.abs(pct)}%
      </span>
    );
  }

  const stockOut = products.filter((p) => p.stock === 0).length;

  // PeakChart data: Weekly = last 7 days; Monthly = the full 30-day series.
  const isWeekly = period === "Weekly";
  const slice = isWeekly ? series.slice(-7) : series;
  const chartData = slice.map((d) => d.revenue_taka);
  const chartLabels = slice.map((d) => dayLabel(d.date));
  const total = chartData.reduce((a, b) => a + b, 0);
  let trend: "up" | "down" | "none" = "none";
  let caption = "Last 30 days";
  if (isWeekly) {
    const prev = series.slice(-14, -7);
    const prevTotal = prev.reduce((a, d) => a + d.revenue_taka, 0);
    if (prev.length === 7 && prevTotal > 0) {
      const pct = Math.round(((total - prevTotal) / prevTotal) * 100);
      trend = pct >= 0 ? "up" : "down";
      caption = `${Math.abs(pct)}% ${pct >= 0 ? "increase" : "decrease"} vs previous week`;
    } else {
      caption = "Last 7 days";
    }
  }

  const delByOrder = new Map(deliveries.map((d) => [d.order_id, d]));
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

      <div className="kpis">
        <div className="card kpi solid">
          <div className="top">
            <span className="tile"><TileIcon d={I.banknote} color="#fff" /></span>
            <span className="label">Revenue Today</span>
          </div>
          <div className="num">{taka(t.revenue_taka)}{deltaPill}</div>
        </div>
        <div className="card kpi">
          <div className="top">
            <span className="tile t-green"><TileIcon d={I.trending} color="#177245" /></span>
            <span className="label">Profit</span>
          </div>
          <div className="num">{taka(t.profit_taka)}</div>
          {t.profit_partial && <div className="mut" style={{ marginTop: 2 }}>Partial — some items have no cost yet</div>}
        </div>
        <div className="card kpi">
          <div className="top">
            <span className="tile t-violet"><TileIcon d={I.clipboard} color="#5B3ED6" /></span>
            <span className="label">Orders Today</span>
          </div>
          <div className="num">{t.orders_today}</div>
        </div>
        <div className="card kpi">
          <div className="top">
            <span className="tile t-sky"><TileIcon d={I.truck} color="#1D6FB8" /></span>
            <span className="label">Deliveries Done</span>
          </div>
          <div className="num">{t.deliveries_completed}</div>
        </div>
        <div className="card kpi">
          <div className="top">
            <span className="tile t-orange"><TileIcon d={I.bag} color="#B45F06" /></span>
            <span className="label">Items Sold</span>
          </div>
          <div className="num">{t.items_sold}</div>
        </div>
        <div className="card kpi">
          <div className="top">
            <span className="tile t-amber"><TileIcon d={I.packageX} color="#96660F" /></span>
            <span className="label">Stock Out Products</span>
          </div>
          <div className="num">
            {stockOut}
            {stockOut > 0 && <span className="pill amber">Low</span>}
          </div>
        </div>
      </div>

      <div className="chart-frame" ref={chartWrapRef}>
        {chartData.length > 0 ? (
          <PeakChart
            data={chartData}
            labels={chartLabels}
            value={total}
            valueSuffix="৳"
            formatValue={(v) => taka(Math.round(v))}
            title="Total revenue"
            caption={caption}
            trend={trend}
            updatedText="Live shop data"
            periods={["Weekly", "Monthly"]}
            period={period}
            onPeriodChange={setPeriod}
            backdrop={false}
            width={chartW}
          />
        ) : (
          <div className="card empty" style={{ width: "100%" }}>
            No sales data yet — the revenue chart appears once orders complete.
          </div>
        )}
      </div>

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
