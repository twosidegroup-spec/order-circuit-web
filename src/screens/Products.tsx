import * as React from "react";
import { api, taka, type Product } from "../api";
import { Sheet, useLoad, Loading, ErrorState, act, toast } from "../ui";

function ProductForm({
  initial,
  onClose,
  onSaved,
}: {
  initial?: Product;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = React.useState(initial?.name ?? "");
  const [price, setPrice] = React.useState(initial ? String(initial.price_taka) : "");
  const [cost, setCost] = React.useState(initial?.cost_taka != null ? String(initial.cost_taka) : "");
  const [stock, setStock] = React.useState(initial ? String(initial.stock) : "0");
  const [threshold, setThreshold] = React.useState(initial ? String(initial.low_stock_threshold) : "5");
  const [sku, setSku] = React.useState(initial?.sku ?? "");
  const [err, setErr] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  return (
    <Sheet title={initial ? "Edit product" : "Add product"} onClose={onClose}>
      {err && <div className="err">{err}</div>}
      <div className="field">
        <label>Product name</label>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Cotton Panjabi" />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div className="field">
          <label>Price (taka)</label>
          <input className="input" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ""))} />
        </div>
        <div className="field">
          <label>Cost (taka, optional)</label>
          <input className="input" inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value.replace(/[^0-9]/g, ""))} />
        </div>
        <div className="field">
          <label>Quantity in stock</label>
          <input className="input" inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value.replace(/[^0-9]/g, ""))} />
        </div>
        <div className="field">
          <label>Low-stock warning at</label>
          <input className="input" inputMode="numeric" value={threshold} onChange={(e) => setThreshold(e.target.value.replace(/[^0-9]/g, ""))} />
        </div>
      </div>
      <div className="field">
        <label>Scan code / SKU (optional — one is generated if left empty)</label>
        <input className="input" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="Leave empty to auto-generate" />
      </div>
      <button
        className="btn primary"
        disabled={busy || !name.trim()}
        style={{ width: "100%" }}
        onClick={async () => {
          setBusy(true);
          const ok = await act(setErr, () =>
            api.saveProduct({
              ...(initial ? { id: initial.id } : {}),
              name: name.trim(),
              sku: sku.trim() ? sku.trim() : null,
              price_taka: parseInt(price || "0", 10),
              cost_taka: cost ? parseInt(cost, 10) : null,
              stock: parseInt(stock || "0", 10),
              low_stock_threshold: parseInt(threshold || "5", 10),
            })
          );
          setBusy(false);
          if (ok) onSaved();
        }}
      >
        {busy ? "Saving…" : initial ? "Save changes" : "Add product"}
      </button>
      {initial && (
        <button
          className="btn danger"
          style={{ width: "100%", marginTop: 10 }}
          onClick={async () => {
            if (!window.confirm(`Delete ${initial.name}? This cannot be undone.`)) return;
            setBusy(true);
            const ok = await act(setErr, () => api.deleteProduct(initial.id));
            setBusy(false);
            if (ok) onSaved();
          }}
        >
          Delete product
        </button>
      )}
    </Sheet>
  );
}

export default function Products() {
  const { data, error, loading, reload } = useLoad(() => api.products());
  const [q, setQ] = React.useState("");
  const [showAdd, setShowAdd] = React.useState(false);
  const [editing, setEditing] = React.useState<Product | null>(null);

  /* ---- optimistic stock steppers ------------------------------------
     The number moves the instant a stepper is tapped; the API call
     happens in the background. Rapid taps coalesce (300ms debounce per
     product) into a single delta call against the engine's relative
     stock endpoint; the server's returned product silently reconciles
     the display. On failure the value rolls back to the last
     server-confirmed stock and a small toast explains. No spinner, no
     disabled state, no list reload — ever — for these micro-actions. */
  const [stocks, setStocks] = React.useState<Record<number, number>>({});
  const confirmedRef = React.useRef<Record<number, number>>({});
  const pendingRef = React.useRef<Record<number, number>>({});
  const flightRef = React.useRef<Set<number>>(new Set());
  const timerRef = React.useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  React.useEffect(() => {
    if (!data) return;
    setStocks((prev) => {
      const next = { ...prev };
      for (const p of data) {
        confirmedRef.current[p.id] = p.stock;
        if (!flightRef.current.has(p.id) && !(pendingRef.current[p.id] ?? 0)) {
          next[p.id] = p.stock;
        }
      }
      return next;
    });
  }, [data]);

  React.useEffect(
    () => () => {
      Object.values(timerRef.current).forEach(clearTimeout);
    },
    []
  );

  const flushStock = React.useCallback((id: number) => {
    if (flightRef.current.has(id)) return;
    const delta = pendingRef.current[id] ?? 0;
    if (!delta) return;
    pendingRef.current[id] = 0;
    flightRef.current.add(id);
    api
      .adjustStock(id, delta)
      .then((prod) => {
        confirmedRef.current[id] = prod.stock;
        flightRef.current.delete(id);
        const rest = pendingRef.current[id] ?? 0;
        setStocks((m) => ({ ...m, [id]: prod.stock + rest }));
        if (rest) flushStock(id);
      })
      .catch(() => {
        flightRef.current.delete(id);
        pendingRef.current[id] = 0;
        setStocks((m) => ({ ...m, [id]: confirmedRef.current[id] ?? m[id] }));
        toast("Couldn't update the stock — it was put back. Check your connection and try again.");
      });
  }, []);

  function step(p: Product, delta: number) {
    const cur = stocks[p.id] ?? p.stock;
    const next = Math.max(0, cur + delta);
    if (next === cur) return;
    setStocks((m) => ({ ...m, [p.id]: next }));
    pendingRef.current[p.id] = (pendingRef.current[p.id] ?? 0) + (next - cur);
    const t = timerRef.current[p.id];
    if (t) clearTimeout(t);
    timerRef.current[p.id] = setTimeout(() => flushStock(p.id), 300);
  }

  const shown = (data ?? []).filter(
    (p) =>
      p.name.toLowerCase().includes(q.toLowerCase()) ||
      (p.scan_code ?? "").toLowerCase().includes(q.toLowerCase()) ||
      (p.sku ?? "").toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div className="page">
      <div className="titlebar">
        <div className="pagetitle">Products</div>
      </div>
      <input
        className="input"
        placeholder="Search products or scan codes…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        style={{ borderRadius: 999, paddingLeft: 18 }}
      />

      {loading && <Loading text="Loading products…" />}
      {error !== null && error !== undefined && !data && <ErrorState error={error} onRetry={reload} />}
      {data && shown.length === 0 && (
        <div className="card empty" style={{ marginTop: 14 }}>
          {q ? "No product matches that search." : "No products yet. Add your first product below — give it a price, a cost and a quantity."}
        </div>
      )}
      <div className="stack" style={{ marginTop: 14 }}>
        {shown.map((p) => {
          const stock = stocks[p.id] ?? p.stock;
          return (
            <div key={p.id} className="card listcard">
              <div className="head">
                <div>
                  <div className="name">{p.name}</div>
                  <div className="sub">
                    {p.scan_code ?? p.sku ?? "No code"} · {taka(p.price_taka)}
                    {p.cost_taka != null ? ` · cost ${taka(p.cost_taka)}` : ""}
                  </div>
                </div>
                {stock === 0 ? (
                  <span className="st flag">Stock out</span>
                ) : stock <= p.low_stock_threshold ? (
                  <span className="st ready">Low stock</span>
                ) : (
                  <span className="st done">In stock</span>
                )}
              </div>
              <div className="foot">
                <span className="stepper">
                  <button onClick={() => step(p, -1)} aria-label="Remove one">
                    −
                  </button>
                  <span className="qty">{stock}</span>
                  <button onClick={() => step(p, 1)} aria-label="Add one">
                    +
                  </button>
                </span>
                <button className="btn soft small" onClick={() => setEditing(p)}>
                  Edit
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: "flex", justifyContent: "center", marginTop: 22 }}>
        <button className="btn primary" style={{ padding: "11px 24px", fontSize: 14 }} onClick={() => setShowAdd(true)}>+ Add Product</button>
      </div>

      {showAdd && (
        <ProductForm
          onClose={() => setShowAdd(false)}
          onSaved={() => {
            setShowAdd(false);
            reload();
          }}
        />
      )}
      {editing && (
        <ProductForm
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
