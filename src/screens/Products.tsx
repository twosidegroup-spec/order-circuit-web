import * as React from "react";
import { api, taka, type Product } from "../api";
import { Sheet, useLoad, Loading, ErrorState, act } from "../ui";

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
  const [err, setErr] = React.useState("");
  const [busyId, setBusyId] = React.useState<number | null>(null);

  const shown = (data ?? []).filter(
    (p) =>
      p.name.toLowerCase().includes(q.toLowerCase()) ||
      (p.scan_code ?? "").toLowerCase().includes(q.toLowerCase()) ||
      (p.sku ?? "").toLowerCase().includes(q.toLowerCase())
  );

  async function step(p: Product, delta: number) {
    if (delta < 0 && p.stock <= 0) return;
    setBusyId(p.id);
    const ok = await act(setErr, () => api.adjustStock(p.id, delta));
    setBusyId(null);
    if (ok) reload();
  }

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
      {err && <div className="err" style={{ marginTop: 12 }}>{err}</div>}

      {loading && <Loading text="Loading products…" />}
      {error !== null && error !== undefined && !data && <ErrorState error={error} onRetry={reload} />}
      {data && shown.length === 0 && (
        <div className="card empty" style={{ marginTop: 14 }}>
          {q ? "No product matches that search." : "No products yet. Add your first product below — give it a price, a cost and a quantity."}
        </div>
      )}
      <div className="stack" style={{ marginTop: 14 }}>
        {shown.map((p) => (
          <div key={p.id} className="card listcard">
            <div className="head">
              <div>
                <div className="name">{p.name}</div>
                <div className="sub">
                  {p.scan_code ?? p.sku ?? "No code"} · {taka(p.price_taka)}
                  {p.cost_taka != null ? ` · cost ${taka(p.cost_taka)}` : ""}
                </div>
              </div>
              {p.stock === 0 ? (
                <span className="st flag">Stock out</span>
              ) : p.low_stock ? (
                <span className="st ready">Low stock</span>
              ) : (
                <span className="st done">In stock</span>
              )}
            </div>
            <div className="foot">
              <span className="stepper">
                <button disabled={busyId === p.id || p.stock <= 0} onClick={() => step(p, -1)} aria-label="Remove one">
                  −
                </button>
                <span className="qty">{p.stock}</span>
                <button disabled={busyId === p.id} onClick={() => step(p, 1)} aria-label="Add one">
                  +
                </button>
              </span>
              <button className="btn soft small" onClick={() => setEditing(p)}>
                Edit
              </button>
            </div>
          </div>
        ))}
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
