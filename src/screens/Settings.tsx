import * as React from "react";
import { ENGINE_URL, clearToken, warmUp } from "../api";

const SHOP_KEY = "oc_shop_name";
const ASSISTANT_KEY = "oc_assistant_key";

export default function Settings({
  shopName,
  setShopName,
  onLogout,
}: {
  shopName: string;
  setShopName: (n: string) => void;
  onLogout: () => void;
}) {
  const [name, setName] = React.useState(shopName);
  const [key, setKey] = React.useState(() => localStorage.getItem(ASSISTANT_KEY) ?? "");
  const [engineState, setEngineState] = React.useState("Not checked yet");
  const [checking, setChecking] = React.useState(false);
  const [saved, setSaved] = React.useState("");

  return (
    <div>
      <div className="card listcard">
        <div className="name">Shop display name</div>
        <div className="sub">Shown in the greeting on Home. Stored on this device only.</div>
        <div style={{ display: "flex", gap: 8, marginTop: 11 }}>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="WRLD & CO."
            style={{ flex: 1 }}
          />
          <button
            className="btn primary small"
            onClick={() => {
              const v = name.trim() || "WRLD & CO.";
              localStorage.setItem(SHOP_KEY, v);
              setShopName(v);
              setSaved("Shop name saved.");
            }}
          >
            Save
          </button>
        </div>
      </div>

      <div className="card listcard" style={{ marginTop: 12 }}>
        <div className="name">Assistant API key</div>
        <div className="sub">
          Optional, stored on this device only — the same field the Android app keeps. The built-in
          assistant answers from your live shop data without it.
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 11 }}>
          <input
            className="input"
            type="password"
            autoComplete="off"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="Not set"
            style={{ flex: 1 }}
          />
          <button
            className="btn primary small"
            onClick={() => {
              if (key.trim()) localStorage.setItem(ASSISTANT_KEY, key.trim());
              else localStorage.removeItem(ASSISTANT_KEY);
              setSaved("Assistant key saved on this device.");
            }}
          >
            Save
          </button>
        </div>
      </div>

      <div className="card listcard" style={{ marginTop: 12 }}>
        <div className="name">Engine</div>
        <div className="sub" style={{ wordBreak: "break-all" }}>{ENGINE_URL}</div>
        <div className="sub" style={{ marginTop: 4 }}>Status: {engineState}</div>
        <div style={{ display: "flex", gap: 8, marginTop: 11, flexWrap: "wrap" }}>
          <button
            className="btn soft small"
            disabled={checking}
            onClick={async () => {
              setChecking(true);
              setEngineState("Checking — the engine may need a moment to wake…");
              const ok = await warmUp();
              setEngineState(ok ? "Awake and answering" : "Did not answer in time — try again in a moment");
              setChecking(false);
            }}
          >
            {checking ? "Checking…" : "Check engine"}
          </button>
          <a
            className="btn soft small"
            href={`${ENGINE_URL}/order`}
            target="_blank"
            rel="noreferrer"
            style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
          >
            Open public order page
          </a>
        </div>
      </div>

      {saved && <div className="note" style={{ marginTop: 12 }}>{saved}</div>}

      <button
        className="btn danger"
        style={{ width: "100%", marginTop: 16 }}
        onClick={() => {
          clearToken();
          onLogout();
        }}
      >
        Log out
      </button>
    </div>
  );
}
