import * as React from "react";
import { api, taka, ApiError, type DeliveryInfo } from "../api";
import { useLoad, Loading, ErrorState, act, deliveryPill, toast } from "../ui";

type DeliveryRow = DeliveryInfo & { customer_name: string };

export default function Delivery() {
  const { data, error, loading, reload, setData } = useLoad(async () => {
    const [deliveries, providers, zones] = await Promise.all([
      api.deliveries(),
      api.providers(),
      api.zones(),
    ]);
    return { deliveries, providers, zones };
  });
  const [err, setErr] = React.useState("");
  const [busyId, setBusyId] = React.useState<number | null>(null);

  /** Multi-step actions (dispatch, courier refresh) keep their busy state. */
  async function run(id: number, fn: () => Promise<unknown>) {
    setBusyId(id);
    const ok = await act(setErr, fn);
    setBusyId(null);
    if (ok) reload();
  }

  /** Status advances are simple value changes — optimistic: the pill and
      the row move instantly, the call reconciles silently in the
      background, and a failure rolls the row back with a small toast. */
  async function advance(d: DeliveryRow, status: string, codCollected?: boolean) {
    const prev = data?.deliveries;
    if (!prev) return;
    setData((cur) =>
      cur
        ? {
            ...cur,
            deliveries: cur.deliveries.map((x) =>
              x.id === d.id
                ? { ...x, status, ...(codCollected !== undefined ? { cod_collected: codCollected } : {}) }
                : x
            ),
          }
        : cur
    );
    try {
      const updated = await api.setDeliveryStatus(d.id, status, codCollected);
      setData((cur) =>
        cur
          ? { ...cur, deliveries: cur.deliveries.map((x) => (x.id === d.id ? { ...x, ...updated } : x)) }
          : cur
      );
    } catch (e) {
      setData((cur) => (cur ? { ...cur, deliveries: prev } : cur));
      toast(e instanceof ApiError ? e.message : "Couldn't update that delivery — it was put back.");
    }
  }

  const ready = (data?.deliveries ?? []).filter((d) => d.status === "READY");
  const others = (data?.deliveries ?? []).filter((d) => d.status !== "READY");

  return (
    <div className="page">
      <div className="titlebar">
        <div className="pagetitle">Delivery</div>
      </div>
      {err && <div className="err">{err}</div>}
      {loading && <Loading text="Loading deliveries…" />}
      {error !== null && error !== undefined && !data && (
        <ErrorState error={error} onRetry={reload} />
      )}
      {data && (
        <>
          <div className="secrow" style={{ margin: "4px 2px 10px" }}>
            <h2>Ready to send</h2>
          </div>
          {ready.length === 0 ? (
            <div className="card empty">
              Nothing waiting. When an order completes, its delivery lands here ready for your Send tap.
            </div>
          ) : (
            <div className="stack">
              {ready.map((d) => (
                <div key={d.id} className="card listcard">
                  <div className="head">
                    <div>
                      <div className="name">
                        Order #{d.order_id} · {d.customer_name || "Customer"}
                      </div>
                      <div className="sub">
                        {d.provider_name ?? "Own rider"} · Charge {taka(d.delivery_charge_taka)} · COD{" "}
                        {taka(d.cod_amount_taka)}
                        {d.courier_name ? ` · ${d.courier_name}` : ""}
                      </div>
                    </div>
                    <span className={deliveryPill(d.status).cls}>{deliveryPill(d.status).label}</span>
                  </div>
                  {d.booking_error && (
                    <div className="err" style={{ marginTop: 9 }}>
                      Last booking problem: {d.booking_error}
                    </div>
                  )}
                  <div style={{ display: "flex", justifyContent: "center", marginTop: 13 }}>
                    <button
                      className="btn primary"
                      style={{ padding: "11px 30px", fontSize: 14.5 }}
                      disabled={busyId === d.id}
                      onClick={() => run(d.id, () => api.dispatchDelivery(d.id))}
                    >
                      {busyId === d.id ? "Sending…" : "Send"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="secrow">
            <h2>On the way &amp; finished</h2>
          </div>
          {others.length === 0 ? (
            <div className="card empty">No other deliveries yet.</div>
          ) : (
            <div className="stack">
              {others.map((d) => (
                <div key={d.id} className="card listcard">
                  <div className="head">
                    <div>
                      <div className="name">
                        Order #{d.order_id} · {d.customer_name || "Customer"}
                      </div>
                      <div className="sub">
                        {d.provider_name ?? ""} · COD {taka(d.cod_amount_taka)}
                        {d.cod_collected ? " (collected)" : ""}
                        {d.external_consignment_id ? ` · ${d.external_consignment_id}` : ""}
                        {d.courier_name ? ` · ${d.courier_name}` : ""}
                      </div>
                    </div>
                    <span className={deliveryPill(d.status).cls}>
                      {deliveryPill(d.status).label}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 11 }}>
                    {d.status === "BOOKED" && (
                      <button
                        className="btn soft small"
                        onClick={() => advance(d, "HANDED_OVER")}
                      >
                        Handed over
                      </button>
                    )}
                    {d.status === "HANDED_OVER" && (
                      <button
                        className="btn soft small"
                        onClick={() => advance(d, "IN_TRANSIT")}
                      >
                        In transit
                      </button>
                    )}
                    {d.status === "IN_TRANSIT" && (
                      <button
                        className="btn soft small"
                        onClick={() => advance(d, "DELIVERED", true)}
                      >
                        Delivered (COD collected)
                      </button>
                    )}
                    {["BOOKED", "HANDED_OVER", "IN_TRANSIT"].includes(d.status) && (
                      <button
                        className="btn danger small"
                        onClick={() => advance(d, "RETURNED")}
                      >
                        Returned
                      </button>
                    )}
                    {d.provider_kind && d.provider_kind !== "manual" && d.external_consignment_id &&
                      !["DELIVERED", "RETURNED"].includes(d.status) && (
                        <button
                          className="btn ghost small"
                          disabled={busyId === d.id}
                          onClick={() => run(d.id, () => api.refreshDeliveryStatus(d.id))}
                        >
                          Refresh status
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="secrow">
            <h2>Courier partners</h2>
          </div>
          <div className="card listcard">
            {data.providers.length === 0 && (
              <div className="mut">No delivery methods configured yet.</div>
            )}
            {data.providers.map((p) => (
              <div key={p.id} className="switchrow">
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 700 }}>
                    {p.name}
                    {p.is_default ? <span className="mut" style={{ fontWeight: 500 }}> · default</span> : null}
                  </div>
                  <div className="mut" style={{ marginTop: 1 }}>
                    {p.kind === "manual"
                      ? "Your own rider — booking always works"
                      : p.connected
                        ? "Connected with your credentials"
                        : "Not connected — add the courier's credentials to book through them"}
                  </div>
                </div>
                {p.kind === "manual" ? (
                  <span className="st done">Ready</span>
                ) : p.connected ? (
                  <span className="st done">Connected</span>
                ) : (
                  <span className="st grey">Not connected</span>
                )}
              </div>
            ))}
            {data.zones.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="mut" style={{ marginBottom: 6 }}>Zones</div>
                <div className="chips">
                  {data.zones.map((z) => (
                    <span key={z.id} className="chip">{z.name}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
