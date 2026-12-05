import * as React from "react";
import { api, saveToken, ApiError } from "../api";

/**
 * Setup / Login — mirrors the Android auth flow:
 * login is the default; a 409 "Not set up yet" flips to setup mode.
 * Setup is password-only — sellers never see a token (owner decision
 * 2026-12-05).
 */
export default function Auth({ onAuthed }: { onAuthed: () => void }) {
  const [mode, setMode] = React.useState<"login" | "setup">("login");
  const [password, setPassword] = React.useState("");
  const [err, setErr] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (password.length < 6) {
      setErr("Password must be at least 6 characters.");
      return;
    }
    setBusy(true);
    try {
      const r =
        mode === "setup"
          ? await api.setup(password)
          : await api.login(password);
      saveToken(r.token);
      onAuthed();
    } catch (ex) {
      if (ex instanceof ApiError && mode === "login" && ex.code === 409) {
        // No owner yet — this engine has never been set up.
        setMode("setup");
        setErr("No password has been set yet — set your password first.");
      } else if (ex instanceof ApiError && mode === "setup" && ex.code === 409) {
        setMode("login");
        setErr("Password already set — log in with it.");
      } else {
        setErr(ex instanceof Error ? ex.message : "Something went wrong.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="authwrap">
      <div style={{ textAlign: "center", marginBottom: 22 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: "#1F639E", letterSpacing: ".04em" }}>
          ORDER CIRCUIT
        </div>
        <div className="mut" style={{ marginTop: 4 }}>
          Your shop's order engine
        </div>
      </div>
      <div className="card authcard">
        <h1>{mode === "setup" ? "Set your password" : "Welcome back"}</h1>
        <p className="sub">
          {mode === "setup"
            ? "This is the first time this shop is being opened. Choose the password only you will use to enter."
            : "Enter your password to open your shop."}
        </p>
        {err && <div className="err">{err}</div>}
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="pw">Password</label>
            <input
              id="pw"
              className="input"
              type="password"
              autoComplete={mode === "setup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
            />
          </div>
          <button
            className="btn primary"
            type="submit"
            disabled={busy}
            style={{ width: "100%", padding: "13px 18px", fontSize: 15 }}
          >
            {busy ? "Please wait…" : mode === "setup" ? "Set password & enter" : "Log in"}
          </button>
        </form>
        <div style={{ textAlign: "center", marginTop: 16 }}>
          <button
            className="linkbtn"
            onClick={() => {
              setErr("");
              setMode(mode === "setup" ? "login" : "setup");
            }}
          >
            {mode === "setup" ? "I already set a password — log in" : "First time here? Set your password"}
          </button>
        </div>
      </div>
      <p className="mut" style={{ textAlign: "center", marginTop: 18, lineHeight: 1.6 }}>
        The engine sleeps when idle — the first open can take up to a minute while it wakes.
      </p>
    </div>
  );
}
