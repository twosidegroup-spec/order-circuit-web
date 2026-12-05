import * as React from "react";
import { api, taka, timeOf, dateOf } from "../api";
import { useLoad, Loading, ErrorState, act } from "../ui";

export default function Payments() {
  const [unmatchedOnly, setUnmatchedOnly] = React.useState(false);
  const { data, error, loading, reload } = useLoad(
    async () => {
      const [payments, orders] = await Promise.all([
        api.payments(unmatchedOnly),
        api.orders(),
      ]);
      return { payments, orders };
    },
    [unmatchedOnly]
  );
  const [err, setErr] = React.useState("");
  const [assignTo, setAssignTo] = React.useState<Record<number, string>>({});
  const [busyId, setBusyId] = React.useState<number | null>(null);

  async function run(id: number, fn: () => Promise<unknown>) {
    setBusyId(id);
    const ok = await act(setErr, fn);
    setBusyId(null);
    if (ok) reload();
  }

  return (
    <div>
      {err && <div className="err">{err}</div>}
      <div className="switchrow" style={{ paddingTop: 0 }}>
        <div>
          <div style={{ fontSize: 14.5, fontWeight: 700 }}>Unmatched only</div>
          <div className="mut">Payments the engine could not match to an order by phone + amount</div>
        </div>
        <button
          className={`tgl ${unmatchedOnly ? "on" : ""}`}
          aria-label="Unmatched only"
          onClick={() => setUnmatchedOnly((v) => !v)}
        />
      </div>

      {loading && <Loading text="Loading payments…" />}
      {error !== null && error !== undefined && !data && <ErrorState error={error} onRetry={reload} />}
      {data && data.payments.length === 0 && (
        <div className="card empty" style={{ marginTop: 12 }}>
          {unmatchedOnly
            ? "No unmatched payments. Detected bKash/Nagad payments are matched to orders automatically."
            : "No payments recorded yet. Detected mobile payments and hand-recorded payments appear here."}
        </div>
      )}
      <div className="stack" style={{ marginTop: 12 }}>
        {(data?.payments ?? []).map((p) => (
          <div key={p.id} className="card listcard">
            <div className="head">
              <div>
                <div className="name">{taka(p.amount_taka)}</div>
                <div className="sub">
                  {p.source} · {p.sender_phone || "unknown sender"}
                  {p.trxid ? ` · TrxID ${p.trxid}` : ""}
                  <br />
                  {dateOf(p.created_at)} {timeOf(p.created_at)}
                </div>
              </div>
              <span className={p.status === "MATCHED" ? "st done" : p.status === "DISPUTED" ? "st flag" : "st ready"}>
                {p.status}
              </span>
            </div>
            <div className="mut" style={{ marginTop: 7 }}>
              {p.order_id !== null ? `Matched to order #${p.order_id}` : "Not matched to any order yet"}
            </div>
            {p.order_id === null && (
              <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                <select
                  className="input"
                  style={{ flex: 1, minWidth: 170 }}
                  value={assignTo[p.id] ?? ""}
                  onChange={(e) => setAssignTo((m) => ({ ...m, [p.id]: e.target.value }))}
                >
                  <option value="">Choose the order…</option>
                  {data!.orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      #{o.id} · {o.customer_name || "Customer"} · {taka(o.total_taka)}
                    </option>
                  ))}
                </select>
                <button
                  className="btn primary small"
                  disabled={busyId === p.id || !assignTo[p.id]}
                  onClick={() => run(p.id, () => api.assignPayment(p.id, parseInt(assignTo[p.id], 10)))}
                >
                  Assign
                </button>
                <button
                  className="btn danger small"
                  disabled={busyId === p.id}
                  onClick={() => run(p.id, () => api.disputePayment(p.id))}
                >
                  Dispute
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
