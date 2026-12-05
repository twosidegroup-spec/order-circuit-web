import * as React from "react";
import {
  api, taka, timeOf, dateOf, ApiError,
  type OrderDetail, type Provider, type Zone,
} from "../api";
import {
  Sheet, useLoad, Loading, ErrorState, act, toast,
  orderBucket, bucketPill, deliveryPill, itemsLine, type OrderBucket,
} from "../ui";
import NimbusNavBar from "../components/NimbusNavBar";

/* ============================ order detail ============================ */

function BookForm({ detail, onDone }: { detail: OrderDetail; onDone: () => void }) {
  const { data } = useLoad(async () => {
    const [providers, zones] = await Promise.all([api.providers(), api.zones()]);
    return { providers, zones };
  });
  const [providerId, setProviderId] = React.useState<number | null>(null);
  const [zoneId, setZoneId] = React.useState<number | null>(null);
  const [courierName, setCourierName] = React.useState("");
  const [courierPhone, setCourierPhone] = React.useState("");
  const [note, setNote] = React.useState("");
  const [err, setErr] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (data && providerId === null) {
      setProviderId(data.providers.find((p) => p.is_default)?.id ?? data.providers[0]?.id ?? null);
      setZoneId(data.zones[0]?.id ?? null);
    }
  }, [data, providerId]);

  if (!data) return <div className="mut" style={{ marginTop: 10 }}>Loading delivery methods…</div>;
  const selected: Provider | undefined = data.providers.find((p) => p.id === providerId);
  const chargeFor = (z: Zone) => z.charges.find((c) => c.provider_id === providerId)?.charge_taka;

  return (
    <div style={{ marginTop: 12 }}>
      {err && <div className="err">{err}</div>}
      <div className="field">
        <label>Method</label>
        {data.providers.length === 0 && (
          <div className="note">No delivery method yet — add one from the Delivery tab first.</div>
        )}
        {data.providers.map((p) => (
          <label key={p.id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "6px 0", fontSize: 14, color: "#0B1220", fontWeight: 500 }}>
            <input type="radio" name="prov" checked={providerId === p.id} onChange={() => setProviderId(p.id)} />
            {p.name}
            {p.kind !== "manual" &&
              (p.connected ? <span className="mut">(connected)</span> : <span style={{ color: "#BE2A5B", fontSize: 12 }}>(not connected — booking will be refused)</span>)}
          </label>
        ))}
      </div>
      <div className="field">
        <label>Zone</label>
        {data.zones.map((z) => (
          <label key={z.id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "6px 0", fontSize: 14, color: "#0B1220", fontWeight: 500 }}>
            <input type="radio" name="zone" checked={zoneId === z.id} onChange={() => setZoneId(z.id)} />
            {z.name}
            {chargeFor(z) !== undefined && <span className="mut">— {taka(chargeFor(z)!)}</span>}
          </label>
        ))}
      </div>
      {selected?.kind === "manual" && (
        <>
          <div className="field">
            <label>Rider / courier name</label>
            <input className="input" value={courierName} onChange={(e) => setCourierName(e.target.value)} />
          </div>
          <div className="field">
            <label>Rider phone</label>
            <input className="input" value={courierPhone} onChange={(e) => setCourierPhone(e.target.value)} />
          </div>
          <div className="field">
            <label>Tracking note</label>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </>
      )}
      <button
        className="btn primary"
        disabled={busy || providerId === null}
        style={{ width: "100%" }}
        onClick={async () => {
          setBusy(true);
          const ok = await act(setErr, () =>
            api.bookDelivery(detail.id, {
              provider_id: providerId,
              ...(zoneId !== null ? { zone_id: zoneId } : {}),
              courier_name: courierName,
              courier_phone: courierPhone,
              tracking_note: note,
            })
          );
          setBusy(false);
          if (ok) onDone();
        }}
      >
        {busy ? "Booking…" : "Book delivery"}
      </button>
    </div>
  );
}

export function OrderDetailSheet({ orderId, onClose }: { orderId: number; onClose: () => void }) {
  const { data, error, loading, reload, setData } = useLoad(() => api.orderDetail(orderId), [orderId]);
  const [err, setErr] = React.useState("");
  const [showBook, setShowBook] = React.useState(false);
  const [amount, setAmount] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const d = data;
  const del = d?.delivery ?? null;
  const charge = del?.delivery_charge_taka ?? 0;
  const due = d ? d.total_taka + charge - d.paid_taka : 0;

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    const ok = await act(setErr, fn);
    setBusy(false);
    if (ok) reload();
  }

  /** Delivery status advances are simple value changes — optimistic:
      the pill moves instantly, the call reconciles silently, and a
      failure rolls the sheet back with a small toast. */
  async function advanceDel(status: string, codCollected?: boolean) {
    if (!d || !d.delivery) return;
    const prev = d;
    const delId = d.delivery.id;
    setData({
      ...d,
      delivery: {
        ...d.delivery,
        status,
        ...(codCollected !== undefined ? { cod_collected: codCollected } : {}),
      },
    });
    try {
      const updated = await api.setDeliveryStatus(delId, status, codCollected);
      setData((cur) => (cur ? { ...cur, delivery: updated } : cur));
    } catch (e) {
      setData(prev);
      toast(e instanceof ApiError ? e.message : "Couldn't update that delivery — it was put back.");
    }
  }

  return (
    <Sheet title={d ? `Order #${d.id}` : "Order"} onClose={onClose}>
      {loading && <Loading text="Loading order…" />}
      {error !== null && error !== undefined && !d && <ErrorState error={error} onRetry={reload} />}
      {d && (
        <div>
          {err && <div className="err">{err}</div>}
          <div style={{ fontSize: 16, fontWeight: 700 }}>{d.customer_name || "Customer"}</div>
          <div className="sub mut" style={{ marginTop: 2 }}>
            {d.customer_phone} · via {d.source}
          </div>
          {d.customer_address && <div style={{ fontSize: 13.5, marginTop: 6 }}>{d.customer_address}</div>}
          {(d.customer_thana || d.customer_district) && (
            <div className="mut" style={{ marginTop: 2 }}>
              {d.customer_thana}
              {d.customer_thana && d.customer_district ? " · " : ""}
              {d.customer_district}
            </div>
          )}
          <div style={{ display: "flex", gap: 7, marginTop: 10, flexWrap: "wrap" }}>
            <span className={bucketPill(orderBucket(d, del ?? undefined)).cls}>
              {bucketPill(orderBucket(d, del ?? undefined)).label}
            </span>
            <span className="st grey">{d.payment_status}</span>
            <span className="st grey">
              {dateOf(d.created_at)} {timeOf(d.created_at)}
            </span>
          </div>
          {d.status === "FLAGGED" && d.flag_reason && (
            <div className="err" style={{ marginTop: 12 }}>{d.flag_reason}</div>
          )}

          <div className="secrow" style={{ margin: "18px 2px 8px" }}><h2 style={{ fontSize: 15 }}>Items</h2></div>
          <div className="mut" style={{ fontSize: 13 }}>{itemsLine(d)}</div>
          {d.items.map((it, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", fontSize: 14 }}>
              <span>{it.product_name} ×{it.qty}</span>
              <span style={{ fontWeight: 600 }}>{taka(it.line_total_taka)}</span>
            </div>
          ))}
          <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 8, borderTop: "1px solid rgba(120,145,185,.16)", marginTop: 4 }}>
            <span style={{ fontWeight: 700 }}>Total</span>
            <span style={{ fontWeight: 800 }}>{taka(d.total_taka)}</span>
          </div>
          {d.invoice && <div className="mut" style={{ marginTop: 6 }}>Invoice: {d.invoice.number}</div>}

          <div className="secrow" style={{ margin: "18px 2px 8px" }}><h2 style={{ fontSize: 15 }}>Payment</h2></div>
          <div style={{ fontSize: 14 }}>
            Paid {taka(d.paid_taka)} of {taka(d.total_taka + charge)}
          </div>
          {due > 0 && (
            <>
              <div className="mut" style={{ marginTop: 4, lineHeight: 1.5 }}>
                Still due: {taka(due)} — detected bKash/Nagad payments land here by themselves, or record one by hand:
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 9 }}>
                <input
                  className="input"
                  inputMode="numeric"
                  placeholder="Amount received (taka)"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))}
                  style={{ flex: 1 }}
                />
                <button
                  className="btn primary"
                  disabled={busy || !(parseInt(amount || "0", 10) > 0)}
                  onClick={() =>
                    run(async () => {
                      await api.manualPayment(d.id, parseInt(amount, 10), "Recorded by hand");
                      setAmount("");
                    })
                  }
                >
                  Record
                </button>
              </div>
            </>
          )}

          <div className="secrow" style={{ margin: "18px 2px 8px" }}><h2 style={{ fontSize: 15 }}>Delivery</h2></div>
          {!del && <div className="mut">No delivery record — it is created when the order completes.</div>}
          {del && (
            <div>
              <div style={{ fontSize: 14, lineHeight: 1.6 }}>
                <span className={deliveryPill(del.status).cls}>{deliveryPill(del.status).label}</span>{" "}
                {del.provider_name ?? ""}
                <br />
                Charge {taka(del.delivery_charge_taka)} · COD {taka(del.cod_amount_taka)}
                {del.cod_collected ? " (collected)" : ""}
                {del.external_consignment_id && (
                  <>
                    <br />Consignment {del.external_consignment_id}
                  </>
                )}
                {del.courier_name && (
                  <>
                    <br />
                    {del.courier_name}
                    {del.courier_phone ? ` · ${del.courier_phone}` : ""}
                  </>
                )}
              </div>
              {del.booking_error && (
                <div className="err" style={{ marginTop: 9 }}>Last booking problem: {del.booking_error}</div>
              )}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 11 }}>
                {del.status === "READY" && (
                  <button className="btn primary" onClick={() => setShowBook((s) => !s)}>
                    Book delivery
                  </button>
                )}
                {del.status === "BOOKED" && (
                  <button className="btn soft" onClick={() => advanceDel("HANDED_OVER")}>
                    Handed over
                  </button>
                )}
                {del.status === "HANDED_OVER" && (
                  <button className="btn soft" onClick={() => advanceDel("IN_TRANSIT")}>
                    In transit
                  </button>
                )}
                {del.status === "IN_TRANSIT" && (
                  <button className="btn soft" onClick={() => advanceDel("DELIVERED", true)}>
                    Delivered (COD collected)
                  </button>
                )}
                {["BOOKED", "HANDED_OVER", "IN_TRANSIT"].includes(del.status) && (
                  <button className="btn danger" onClick={() => advanceDel("RETURNED")}>
                    Returned
                  </button>
                )}
                {del.provider_kind && del.provider_kind !== "manual" && del.external_consignment_id &&
                  !["DELIVERED", "RETURNED"].includes(del.status) && (
                    <button className="btn ghost" disabled={busy} onClick={() => run(() => api.refreshDeliveryStatus(del.id))}>
                      Check courier status
                    </button>
                  )}
              </div>
              {showBook && del.status === "READY" && (
                <BookForm detail={d} onDone={() => { setShowBook(false); reload(); }} />
              )}
            </div>
          )}

          <div className="secrow" style={{ margin: "18px 2px 8px" }}>
            <h2 style={{ fontSize: 15 }}>Circuit trail — how this order walked home</h2>
          </div>
          <div className="trail">
            {d.circuit_trail.map((s, i) => (
              <div key={i} className="step">
                <span className={`dot ${s.status === "OK" ? "ok" : s.status === "FAILED" ? "fail" : ""}`} />
                <div>
                  <div className="sname">{s.step}</div>
                  {s.detail && <div className="sdetail">{s.detail}</div>}
                  {s.at && (
                    <div className="sdetail">
                      {dateOf(s.at)} {timeOf(s.at)}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}

/* ============================ new order ============================ */

function NewOrderSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { data: products } = useLoad(() => api.products());
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [qty, setQty] = React.useState<Record<number, number>>({});
  const [err, setErr] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  return (
    <Sheet title="New order (manual)" onClose={onClose}>
      {err && <div className="err">{err}</div>}
      <div className="field">
        <label>Customer name</label>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="field">
        <label>Phone</label>
        <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <div className="field">
        <label>Address</label>
        <textarea className="input" value={address} onChange={(e) => setAddress(e.target.value)} />
      </div>
      <div className="field">
        <label>Items</label>
        {(products ?? []).map((p) => (
          <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0" }}>
            <span style={{ fontSize: 14 }}>
              {p.name} <span className="mut">({taka(p.price_taka)})</span>
            </span>
            <span className="stepper">
              <button onClick={() => setQty((q) => ({ ...q, [p.id]: Math.max(0, (q[p.id] ?? 0) - 1) }))}>−</button>
              <span className="qty">{qty[p.id] ?? 0}</span>
              <button onClick={() => setQty((q) => ({ ...q, [p.id]: (q[p.id] ?? 0) + 1 }))}>+</button>
            </span>
          </div>
        ))}
        {(products ?? []).length === 0 && <div className="mut">No products yet — add products first.</div>}
      </div>
      <button
        className="btn primary"
        disabled={busy}
        style={{ width: "100%" }}
        onClick={async () => {
          const items = (products ?? [])
            .filter((p) => (qty[p.id] ?? 0) > 0)
            .map((p) => ({
              ...(p.sku ? { sku: p.sku } : {}),
              name: p.name,
              qty: qty[p.id],
            }));
          if (items.length === 0) {
            setErr("Pick at least one item.");
            return;
          }
          setBusy(true);
          const ok = await act(setErr, () =>
            api.createOrder({
              customer_name: name,
              customer_phone: phone,
              customer_address: address,
              items,
            })
          );
          setBusy(false);
          if (ok) onSaved();
        }}
      >
        {busy ? "Placing…" : "Place order"}
      </button>
    </Sheet>
  );
}

/* ============================ orders screen ============================ */

const FILTERS: { key: string; label: string; test?: OrderBucket }[] = [
  { key: "all", label: "All" },
  { key: "new", label: "New", test: "new" },
  { key: "sent", label: "Sent", test: "sent" },
  { key: "done", label: "Done", test: "done" },
];

export default function Orders() {
  const { data, error, loading, reload } = useLoad(async () => {
    const [orders, deliveries] = await Promise.all([api.orders(), api.deliveries()]);
    return { orders, deliveries };
  });
  const [filter, setFilter] = React.useState("all");
  const [openId, setOpenId] = React.useState<number | null>(null);
  const [showNew, setShowNew] = React.useState(false);

  const delByOrder = new Map((data?.deliveries ?? []).map((d) => [d.order_id, d]));
  const shown = (data?.orders ?? []).filter((o) => {
    if (filter === "all") return true;
    const b = orderBucket(o, delByOrder.get(o.id));
    if (filter === "new") return b === "new" || b === "flagged";
    return b === filter;
  });

  return (
    <div className="page">
      <div className="titlebar">
        <div className="pagetitle">Orders</div>
        <button className="btn primary small" onClick={() => setShowNew(true)}>
          + New order
        </button>
      </div>
      <NimbusNavBar
        variant="tabs"
        ariaLabel="Order filter"
        items={FILTERS.map((f) => ({ label: f.label }))}
        activeIndex={Math.max(0, FILTERS.findIndex((f) => f.key === filter))}
        onChange={(i) => setFilter(FILTERS[i].key)}
      />

      {loading && <Loading text="Loading orders…" />}
      {error !== null && error !== undefined && !data && <ErrorState error={error} onRetry={reload} />}
      {data && shown.length === 0 && (
        <div className="card empty" style={{ marginTop: 14 }}>
          No orders here yet. Orders arrive by themselves through the webhook and the public form — or add one with + New order.
        </div>
      )}
      {data && shown.length > 0 && (
        <div className="card orders-card" style={{ marginTop: 14 }}>
          {shown.map((o) => {
            const pill = bucketPill(orderBucket(o, delByOrder.get(o.id)));
            return (
              <button key={o.id} className="orow" onClick={() => setOpenId(o.id)}>
                <div>
                  <div className="nm">
                    #{o.id} · {o.customer_name || "Customer"}
                  </div>
                  <div className="meta">
                    {o.customer_phone} · via {o.source} · {dateOf(o.created_at)} {timeOf(o.created_at)}
                  </div>
                  {o.status === "FLAGGED" && o.flag_reason && (
                    <div className="meta" style={{ color: "#BE2A5B" }}>{o.flag_reason}</div>
                  )}
                </div>
                <div className="right">
                  <div className="amt">{taka(o.total_taka)}</div>
                  <span className={pill.cls}>{pill.label}</span>{" "}
                  <span className="st grey">{o.payment_status}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {openId !== null && (
        <OrderDetailSheet
          orderId={openId}
          onClose={() => {
            setOpenId(null);
            reload();
          }}
        />
      )}
      {showNew && (
        <NewOrderSheet
          onClose={() => setShowNew(false)}
          onSaved={() => {
            setShowNew(false);
            reload();
          }}
        />
      )}
    </div>
  );
}
