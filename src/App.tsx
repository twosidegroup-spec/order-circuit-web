import * as React from "react";
import { api, loadToken, clearToken, warmUp } from "./api";
import { ToastHost } from "./ui";
import NimbusNavBar from "./components/NimbusNavBar";
import GlassFilter from "./components/GlassFilter";
import Auth from "./screens/Auth";
import Home from "./screens/Home";
import Orders, { OrderDetailSheet } from "./screens/Orders";
import Products from "./screens/Products";
import Delivery from "./screens/Delivery";
import More from "./screens/More";

const SHOP_KEY = "oc_shop_name";

type Boot = "waking" | "ready";

export default function App() {
  const [boot, setBoot] = React.useState<Boot>("waking");
  const [waking, setWaking] = React.useState(false);
  const [authed, setAuthed] = React.useState(false);
  const [tab, setTab] = React.useState(0);
  const [openOrderId, setOpenOrderId] = React.useState<number | null>(null);
  const [shopName, setShopName] = React.useState(
    () => localStorage.getItem(SHOP_KEY) || "WRLD & CO."
  );

  React.useEffect(() => {
    let live = true;
    (async () => {
      // The hosted engine sleeps when idle; wake it before anything else,
      // exactly like the Android app does on open.
      await warmUp((w) => {
        if (live) setWaking(w);
      });
      if (!live) return;
      const token = loadToken();
      if (token) {
        try {
          await api.authCheck();
          if (live) setAuthed(true);
        } catch {
          clearToken();
          if (live) setAuthed(false);
        }
      }
      if (live) setBoot("ready");
    })();
    return () => {
      live = false;
    };
  }, []);

  if (boot === "waking") {
    return (
      <div className="page">
        <div className="center-state" style={{ paddingTop: 120 }}>
          <div className="spinner" />
          <div className="big">{waking ? "Waking the engine…" : "Starting…"}</div>
          <div className="small">
            The engine sleeps when idle — the first open can take up to a minute.
          </div>
        </div>
      </div>
    );
  }

  if (!authed) {
    return (
      <>
        <GlassFilter />
        <Auth onAuthed={() => setAuthed(true)} />
      </>
    );
  }

  return (
    <>
      <GlassFilter />
      {tab === 0 && (
        <Home
          shopName={shopName}
          onSeeAll={() => setTab(1)}
          onOpenOrder={(id) => setOpenOrderId(id)}
          onAvatar={() => setTab(4)}
          onNeedsYou={() => setTab(4)}
          onCod={() => setTab(3)}
        />
      )}
      {tab === 1 && <Orders />}
      {tab === 2 && <Products />}
      {tab === 3 && <Delivery />}
      {tab === 4 && (
        <More
          shopName={shopName}
          setShopName={setShopName}
          onLogout={() => {
            setAuthed(false);
            setTab(0);
          }}
        />
      )}

      {openOrderId !== null && (
        <OrderDetailSheet orderId={openOrderId} onClose={() => setOpenOrderId(null)} />
      )}

      <ToastHost />
      <div className="navdock">
        <NimbusNavBar activeIndex={tab} onChange={setTab} />
      </div>
    </>
  );
}
