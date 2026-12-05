import * as React from "react";
import { api } from "../api";
import AssistantChat from "./AssistantChat";
import Team from "./Team";
import Payments from "./Payments";
import Settings from "./Settings";

type Sub = "menu" | "chat" | "team" | "payments" | "settings";

const TITLES: Record<Exclude<Sub, "menu">, string> = {
  chat: "Assistant",
  team: "Assistant Team",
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
            <button className="iconchip" onClick={() => setSub("menu")} aria-label="Back to More">
              ←
            </button>
            <div className="pagetitle" style={{ fontSize: 22 }}>
              {TITLES[sub]}
            </div>
          </div>
        </div>
        {sub === "chat" && <AssistantChat />}
        {sub === "team" && <Team />}
        {sub === "payments" && <Payments />}
        {sub === "settings" && (
          <Settings shopName={shopName} setShopName={setShopName} onLogout={onLogout} />
        )}
      </div>
    );
  }

  return (
    <div className="page">
      <div className="titlebar">
        <div className="pagetitle">More</div>
      </div>
      <div className="card" style={{ padding: "4px 16px" }}>
        <button className="menurow" onClick={() => setSub("chat")}>
          <span>
            <span className="mt">Assistant</span>
            <span className="ms" style={{ display: "block" }}>
              Ask about sales, stock and dues — answers from your live data
            </span>
          </span>
          <span className="chev">›</span>
        </button>
        <button className="menurow" onClick={() => setSub("team")}>
          <span>
            <span className="mt">Assistant Team</span>
            <span className="ms" style={{ display: "block" }}>
              Approval Queue, Knowledge, Test Inbox, conversations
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
