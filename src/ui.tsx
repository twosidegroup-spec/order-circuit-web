import * as React from "react";
import { ApiError, type OrderSummary, type OrderDetail, type DeliveryInfo } from "./api";

/** Bottom sheet overlay used for detail views and forms. */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="sheet-veil"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet" role="dialog" aria-label={title}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 14,
          }}
        >
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button
            className="iconchip"
            style={{ width: 34, height: 34, fontSize: 15 }}
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Loading({ text = "Loading…" }: { text?: string }) {
  return (
    <div className="center-state">
      <div className="spinner" />
      <div className="big">{text}</div>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : "Something went wrong.";
  return (
    <div className="center-state">
      <div className="big">Could not load</div>
      <div className="small">{msg}</div>
      {onRetry && (
        <button className="btn primary" style={{ marginTop: 16 }} onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

/** Simple data-loading hook: runs fn once (and on deps change), exposes reload. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = React.useState<T | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(true);
  const fnRef = React.useRef(fn);
  fnRef.current = fn;

  const reload = React.useCallback(() => {
    setLoading(true);
    setError(null);
    fnRef
      .current()
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch((e) => {
        setError(e);
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  React.useEffect(() => {
    reload();
  }, [reload]);

  return { data, error, loading, reload, setData };
}

/** Run an action, surface failures via errText; returns true on success. */
export async function act(
  setErr: (s: string) => void,
  fn: () => Promise<unknown>
): Promise<boolean> {
  setErr("");
  try {
    await fn();
    return true;
  } catch (e) {
    setErr(e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
    return false;
  }
}

/* ---------- tiny toast (optimistic-update rollbacks, minor notes) ---------- */

let toastSink: ((msg: string) => void) | null = null;

/** Show a small, brief, unobtrusive note at the bottom of the screen. */
export function toast(msg: string) {
  toastSink?.(msg);
}

/** Mounted once at the app root; renders whatever toast() last sent. */
export function ToastHost() {
  const [note, setNote] = React.useState<{ id: number; msg: string } | null>(null);
  React.useEffect(() => {
    toastSink = (msg) => setNote({ id: Date.now() + Math.random(), msg });
    return () => {
      toastSink = null;
    };
  }, []);
  React.useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote((n) => (n?.id === note.id ? null : n)), 2600);
    return () => clearTimeout(t);
  }, [note]);
  if (!note) return null;
  return (
    <div key={note.id} className="toast" role="status">
      {note.msg}
    </div>
  );
}

/* ---------- order / delivery display helpers ---------- */

export type OrderBucket = "new" | "sent" | "done" | "flagged";

export function orderBucket(o: OrderSummary, d?: DeliveryInfo): OrderBucket {
  if (o.status === "FLAGGED") return "flagged";
  if (o.status === "DONE") return "done";
  if (d) {
    if (d.status === "DELIVERED") return "done";
    if (d.status === "BOOKED" || d.status === "HANDED_OVER" || d.status === "IN_TRANSIT")
      return "sent";
  }
  return "new";
}

export function bucketPill(b: OrderBucket): { label: string; cls: string } {
  switch (b) {
    case "new":
      return { label: "New", cls: "st ready" };
    case "sent":
      return { label: "Sent", cls: "st sent" };
    case "done":
      return { label: "Done", cls: "st done" };
    case "flagged":
      return { label: "Needs attention", cls: "st flag" };
  }
}

export function deliveryPill(status: string): { label: string; cls: string } {
  switch (status) {
    case "READY":
      return { label: "Ready", cls: "st ready" };
    case "BOOKED":
      return { label: "Booked", cls: "st sent" };
    case "HANDED_OVER":
      return { label: "Handed over", cls: "st sent" };
    case "IN_TRANSIT":
      return { label: "In transit", cls: "st sent" };
    case "DELIVERED":
      return { label: "Delivered", cls: "st done" };
    case "RETURNED":
      return { label: "Returned", cls: "st flag" };
    default:
      return { label: status, cls: "st grey" };
  }
}

export function itemsLine(o: OrderDetail): string {
  return o.items.map((i) => `${i.product_name} ×${i.qty}`).join(", ");
}
