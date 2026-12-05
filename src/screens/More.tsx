import * as React from "react";
import { api, ENGINE_URL } from "../api";
import Assistant from "./Assistant";
import Payments from "./Payments";
import Settings from "./Settings";

type Sub = "menu" | "assistant" | "payments" | "settings";

const TITLES: Record<Exclude<Sub, "menu">, string> = {
  assistant: "Assistant",
  payments: "Payments",
  settings: "Settings",
};

export default function More({
  shopName,
  setShopName,
  onLogout,
}: {
  shopName: string;
  setShopName: (n: string) => void;
  onLogout: () => void;
}) {
  const [sub, setSub] = React.useState<Sub>("menu");
  const [pending, setPending] = React.useState(0);

  React.useEffect(() => {
    if (sub !== "menu") return;
    let live = true;
    api
      .teamStatus()
      .then((s) => {
        if (live) setPending(s.pending_approvals);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [sub]);

  if (sub !== "menu") {
    return (
      <div className="page">
        <div className="titlebar">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button className="iconchip" onClick={() => setSub("menu")} aria-label="Back to profile">
              ←
            </button>
            <div className="pagetitle" style={{ fontSize: 22 }}>
              {TITLES[sub]}
            </div>
          </div>
        </div>
        {sub === "assistant" && <Assistant />}
        {sub === "payments" && <Payments />}
        {sub === "settings" && (
          <Settings shopName={shopName} setShopName={setShopName} onLogout={onLogout} />
        )}
      </div>
    );
  }

  const initial = (shopName.trim()[0] ?? "S").toUpperCase();

  return (
    <div className="page">
      {/* Facebook-style profile header: cover band, circular avatar
          overlapping its lower edge, shop name centred below. */}
      <div className="profile-cover" />
      <div className="profile-ava" aria-hidden="true">{initial}</div>
      <div className="profile-name">{shopName}</div>
      <div className="profile-sub">Seller account</div>
      <div className="profile-linkrow">
        <a className="profile-link" href={`${ENGINE_URL}/order`} target="_blank" rel="noreferrer">
          Public order page ↗
        </a>
      </div>

      <div className="card" style={{ padding: "4px 16px", marginTop: 20 }}>
        <button className="menurow" onClick={() => setSub("assistant")}>
          <span>
            <span className="mt">Assistant</span>
            <span className="ms" style={{ display: "block" }}>
              Chat, Approval Queue, Knowledge, Test Inbox, conversations — everything in one place
            </span>
          </span>
          {pending > 0 ? <span className="badge">{pending}</span> : <span className="chev">›</span>}
        </button>
        <button className="menurow" onClick={() => setSub("payments")}>
          <span>
            <span className="mt">Payments</span>
            <span className="ms" style={{ display: "block" }}>
              Detected bKash/Nagad payments, matching and disputes
            </span>
          </span>
          <span className="chev">›</span>
        </button>
        <button className="menurow" onClick={() => setSub("settings")}>
          <span>
            <span className="mt">Settings</span>
            <span className="ms" style={{ display: "block" }}>
              Shop name, engine status, log out
            </span>
          </span>
          <span className="chev">›</span>
        </button>
      </div>
    </div>
  );
}
