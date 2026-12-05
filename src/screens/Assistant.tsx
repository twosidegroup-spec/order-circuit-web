import * as React from "react";
import {
  api, timeOf, dateOf, ApiError,
  type ApprovalItem, type AutoSettingItem, type ConversationItem, type KnowledgeItem,
} from "../api";
import { Sheet, useLoad, Loading, act, toast } from "../ui";
import NimbusNavBar from "../components/NimbusNavBar";
import AssistantChat from "./AssistantChat";

/* The ONE Assistant (owner order 2026-12-05): the seller chat and
   everything the old separate "Assistant Team" held — Approval Queue,
   Knowledge, Test Inbox, Conversations, Comments, Post Drafts, Page
   Tasks, auto-settings and the audit log — live here as liquid tabs.
   Chat is the first/default view. */

const TABS = ["Chat", "Approvals", "Knowledge", "Inbox", "Page"] as const;
type Tab = (typeof TABS)[number];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <div className="secrow">
        <h2>{title}</h2>
      </div>
      {children}
    </>
  );
}

/* ------------------------------ approvals ------------------------------ */

function ApprovalCard({ item, onDone }: { item: ApprovalItem; onDone: () => void }) {
  const [body, setBody] = React.useState(item.body);
  const [err, setErr] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  return (
    <div className="card listcard">
      <div className="head">
        <div>
          <div className="name">{item.title || item.kind}</div>
          <div className="sub">
            {item.assistant} · {item.kind}
            {item.category ? ` · ${item.category}` : ""}
          </div>
        </div>
        <span className="st ready">Pending</span>
      </div>
      {item.note && <div className="note" style={{ marginTop: 9 }}>{item.note}</div>}
      {err && <div className="err" style={{ marginTop: 9 }}>{err}</div>}
      <textarea
        className="input"
        style={{ marginTop: 9 }}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        aria-label="Reply text (you can edit before approving)"
      />
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button
          className="btn primary small"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const ok = await act(setErr, () =>
              api.approveItem(item.id, body !== item.body ? body : undefined)
            );
            setBusy(false);
            if (ok) onDone();
          }}
        >
          Approve
        </button>
        <button
          className="btn danger small"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const ok = await act(setErr, () => api.rejectItem(item.id));
            setBusy(false);
            if (ok) onDone();
          }}
        >
          Reject
        </button>
      </div>
    </div>
  );
}

function ApprovalsPanel() {
  const status = useLoad(() => api.teamStatus());
  const approvals = useLoad(() => api.approvals("PENDING"));
  const s = status.data;
  return (
    <div>
      {s && (
        <div className="card listcard">
          <div className="name">Inbox status</div>
          <div className="sub" style={{ lineHeight: 1.6 }}>
            {s.pending_approvals} waiting for your approval · {s.open_conversations} open conversations ·{" "}
            {s.flagged_conversations} flagged · {s.new_comments} new comments
          </div>
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
            {s.channels.map((ch) => (
              <div key={ch.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 13.5 }}>
                  {ch.label} <span className="mut">— {ch.note}</span>
                </span>
                {ch.connected ? <span className="st done">Connected</span> : <span className="st grey">Not connected</span>}
              </div>
            ))}
          </div>
        </div>
      )}
      <Section title={`Approval Queue${s ? ` (${s.pending_approvals})` : ""}`}>
        {approvals.loading && <Loading text="Loading approvals…" />}
        <div className="stack">
          {(approvals.data ?? []).map((a) => (
            <ApprovalCard key={a.id} item={a} onDone={() => { approvals.reload(); status.reload(); }} />
          ))}
          {!approvals.loading && (approvals.data ?? []).length === 0 && (
            <div className="card empty">Nothing waits for you. When the assistant is unsure, its draft lands here — nothing goes out without your approval.</div>
          )}
        </div>
      </Section>
    </div>
  );
}

/* ------------------------------ knowledge ------------------------------ */

function KnowledgePanel() {
  const { data, reload } = useLoad(() => api.knowledge());
  const [editing, setEditing] = React.useState<KnowledgeItem | "new" | null>(null);
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [category, setCategory] = React.useState("");
  const [err, setErr] = React.useState("");

  function open(k: KnowledgeItem | "new") {
    setEditing(k);
    setTitle(k === "new" ? "" : k.title);
    setBody(k === "new" ? "" : k.body);
    setCategory(k === "new" ? "" : k.category);
    setErr("");
  }

  return (
    <div>
      <div className="note">
        Everything the DM Manager is allowed to say comes from here and your product list. It never invents prices or policies.
      </div>
      <div className="stack">
        {(data ?? []).map((k) => (
          <div key={k.id} className="card listcard">
            <div className="head">
              <div>
                <div className="name" style={{ fontSize: 14.5 }}>{k.title}</div>
                <div className="sub">{k.category}</div>
              </div>
              <button className="btn soft small" onClick={() => open(k)}>Edit</button>
            </div>
            <div style={{ fontSize: 13.5, marginTop: 7, lineHeight: 1.55 }}>{k.body}</div>
          </div>
        ))}
        {(data ?? []).length === 0 && <div className="card empty">No knowledge yet. Add your delivery policy, return rules, offers — anything customers ask about.</div>}
      </div>
      {editing === null ? (
        <button className="btn primary small" style={{ marginTop: 12 }} onClick={() => open("new")}>
          + Add knowledge
        </button>
      ) : (
        <div className="card listcard" style={{ marginTop: 12 }}>
          {err && <div className="err">{err}</div>}
          <div className="field">
            <label>Title</label>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="field">
            <label>Category</label>
            <input className="input" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. delivery, returns, offers" />
          </div>
          <div className="field">
            <label>What the assistant may say</label>
            <textarea className="input" value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              className="btn primary small"
              disabled={!title.trim() || !body.trim()}
              onClick={async () => {
                const ok = await act(setErr, () =>
                  api.saveKnowledge(editing === "new" ? null : editing.id, title.trim(), body.trim(), category.trim())
                );
                if (ok) {
                  setEditing(null);
                  reload();
                }
              }}
            >
              Save
            </button>
            <button className="btn ghost small" onClick={() => setEditing(null)}>Cancel</button>
            {editing !== "new" && (
              <button
                className="btn danger small"
                onClick={async () => {
                  const ok = await act(setErr, () => api.deleteKnowledge(editing.id));
                  if (ok) {
                    setEditing(null);
                    reload();
                  }
                }}
              >
                Delete
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------- inbox -------------------------------- */

function ConversationSheet({ id, onClose }: { id: number; onClose: () => void }) {
  const { data, reload } = useLoad(() => api.conversation(id), [id]);
  const [err, setErr] = React.useState("");
  const c: ConversationItem | null = data;
  return (
    <Sheet title={c ? `${c.customer_name || "Customer"} · ${c.channel}` : "Conversation"} onClose={onClose}>
      {!c && <Loading text="Loading conversation…" />}
      {c && (
        <div>
          {err && <div className="err">{err}</div>}
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
            <span className="st grey">{c.state}</span>
            {c.flagged && <span className="st flag">Flagged{c.flag_reason ? `: ${c.flag_reason}` : ""}</span>}
            {c.order_id !== null && <span className="st sent">Order #{c.order_id}</span>}
          </div>
          {Object.keys(c.collected ?? {}).length > 0 && (
            <div className="note" style={{ marginTop: 11 }}>
              {Object.entries(c.collected).map(([k, v]) => (
                <div key={k}>
                  <strong>{k}:</strong> {v}
                </div>
              ))}
            </div>
          )}
          <div className="chatlog" style={{ marginTop: 12 }}>
            {(c.messages ?? []).map((m) => (
              <div key={m.id} className={`bubble ${m.sender === "customer" ? "bot" : "me"}`}>
                {m.body}
                <div style={{ fontSize: 10.5, opacity: 0.65, marginTop: 3 }}>
                  {m.sender} · {m.delivery}
                  {m.at ? ` · ${dateOf(m.at)} ${timeOf(m.at)}` : ""}
                </div>
              </div>
            ))}
            {(c.messages ?? []).length === 0 && <div className="mut">No messages stored on this conversation.</div>}
          </div>
          {c.summary && <div className="mut" style={{ marginTop: 10 }}>{c.summary}</div>}
          {c.state !== "CLOSED" && (
            <button
              className="btn soft"
              style={{ marginTop: 13 }}
              onClick={async () => {
                const ok = await act(setErr, () => api.closeConversation(c.id));
                if (ok) {
                  reload();
                  onClose();
                }
              }}
            >
              Close conversation
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
}

function InboxPanel() {
  const convs = useLoad(() => api.conversations());
  const comments = useLoad(() => api.comments());
  const [openConv, setOpenConv] = React.useState<number | null>(null);
  const [err, setErr] = React.useState("");
  const [testText, setTestText] = React.useState("");
  const [testResult, setTestResult] = React.useState("");
  const [testBusy, setTestBusy] = React.useState(false);

  return (
    <div>
      {err && <div className="err">{err}</div>}
      <Section title="Test Inbox">
        <div className="card listcard">
          <div className="sub" style={{ marginBottom: 10 }}>
            Pretend to be a customer — try "Hielo price?" or "I want to order" — and watch the DM Manager answer, ask for details, or hand the conversation to you. Internal only; nothing reaches a real customer.
          </div>
          {testResult && <div className="note">{testResult}</div>}
          <textarea
            className="input"
            placeholder="Customer message"
            value={testText}
            onChange={(e) => setTestText(e.target.value)}
          />
          <button
            className="btn primary small"
            style={{ marginTop: 10 }}
            disabled={testBusy || !testText.trim()}
            onClick={async () => {
              setTestBusy(true);
              const ok = await act(setErr, async () => {
                const r = await api.testMessage(testText.trim());
                const action = typeof r.action === "string" ? r.action : "handled";
                const apId = typeof r.approval_id === "number" && r.approval_id > 0 ? ` · approval item #${r.approval_id}` : "";
                setTestResult(`DM Manager: ${action}${apId}`);
                setTestText("");
              });
              setTestBusy(false);
              if (ok) convs.reload();
            }}
          >
            {testBusy ? "Sending…" : "Send as customer"}
          </button>
        </div>
      </Section>

      <Section title="Conversations">
        <div className="stack">
          {(convs.data ?? []).map((c) => (
            <button
              key={c.id}
              className="card listcard"
              style={{ textAlign: "left", cursor: "pointer", width: "100%", font: "inherit", color: "inherit" }}
              onClick={() => setOpenConv(c.id)}
            >
              <div className="head">
                <div>
                  <div className="name" style={{ fontSize: 14.5 }}>{c.customer_name || c.customer_ref || "Customer"}</div>
                  <div className="sub">{c.channel} · {c.state}{c.summary ? ` · ${c.summary}` : ""}</div>
                </div>
                {c.flagged ? <span className="st flag">Flagged</span> : <span className="st grey">{c.state}</span>}
              </div>
            </button>
          ))}
          {(convs.data ?? []).length === 0 && <div className="card empty">No customer conversations yet.</div>}
        </div>
      </Section>

      <Section title="Comments">
        <div className="stack">
          {(comments.data ?? []).map((c) => (
            <div key={c.id} className="card listcard">
              <div className="head">
                <div>
                  <div className="name" style={{ fontSize: 14.5 }}>{c.author_name || "Customer"}</div>
                  <div className="sub">{dateOf(c.created_at)} {timeOf(c.created_at)}</div>
                </div>
                <span className="st violet">{c.classification}</span>
              </div>
              <div style={{ fontSize: 13.5, marginTop: 6, lineHeight: 1.55 }}>{c.body}</div>
              <div className="mut" style={{ marginTop: 5 }}>{c.status}</div>
            </div>
          ))}
          {(comments.data ?? []).length === 0 && <div className="card empty">No comments pulled in yet.</div>}
        </div>
      </Section>

      {openConv !== null && <ConversationSheet id={openConv} onClose={() => { setOpenConv(null); convs.reload(); }} />}
    </div>
  );
}

/* --------------------------------- page --------------------------------- */

function PagePanel() {
  const drafts = useLoad(() => api.postDrafts());
  const tasks = useLoad(() => api.pageTasks());
  const autos = useLoad(() => api.autoSettings());
  const audit = useLoad(() => api.auditLog());
  const [err, setErr] = React.useState("");
  const [draftTitle, setDraftTitle] = React.useState("");
  const [draftCaption, setDraftCaption] = React.useState("");
  const [taskKind, setTaskKind] = React.useState("logo");
  const [taskTitle, setTaskTitle] = React.useState("");
  const [taskDetail, setTaskDetail] = React.useState("");

  /** Auto-setting toggles are simple value changes — flip instantly,
      reconcile silently, roll back with a toast on failure. */
  async function flip(a: AutoSettingItem) {
    autos.setData((cur) =>
      (cur ?? []).map((x) => (x.category === a.category ? { ...x, enabled: !x.enabled } : x))
    );
    try {
      await api.setAutoSetting(a.category, !a.enabled);
    } catch (e) {
      autos.setData((cur) =>
        (cur ?? []).map((x) => (x.category === a.category ? { ...x, enabled: a.enabled } : x))
      );
      toast(e instanceof ApiError ? e.message : "Couldn't change that setting — it was put back.");
    }
  }

  return (
    <div>
      {err && <div className="err">{err}</div>}
      <Section title="Post drafts (Page Manager)">
        <div className="stack">
          {(drafts.data ?? []).map((d) => (
            <div key={d.id} className="card listcard">
              <div className="head">
                <div>
                  <div className="name" style={{ fontSize: 14.5 }}>{d.title}</div>
                  <div className="sub">{d.status}{d.scheduled_for ? ` · ${d.scheduled_for}` : ""}</div>
                </div>
              </div>
              <div style={{ fontSize: 13.5, marginTop: 6, lineHeight: 1.55 }}>{d.caption}</div>
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <button
                  className="btn soft small"
                  onClick={async () => {
                    if (await act(setErr, () => api.submitPostDraft(d.id))) drafts.reload();
                  }}
                >
                  Submit for approval
                </button>
                <button
                  className="btn danger small"
                  onClick={async () => {
                    if (await act(setErr, () => api.deletePostDraft(d.id))) drafts.reload();
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="card listcard" style={{ marginTop: 12 }}>
          <div className="field">
            <label>New draft title</label>
            <input className="input" value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} />
          </div>
          <div className="field">
            <label>Caption</label>
            <textarea className="input" value={draftCaption} onChange={(e) => setDraftCaption(e.target.value)} />
          </div>
          <button
            className="btn primary small"
            disabled={!draftTitle.trim()}
            onClick={async () => {
              const ok = await act(setErr, () =>
                api.createPostDraft({ title: draftTitle.trim(), caption: draftCaption.trim() })
              );
              if (ok) {
                setDraftTitle("");
                setDraftCaption("");
                drafts.reload();
              }
            }}
          >
            Create draft
          </button>
        </div>
      </Section>

      <Section title="Page tasks">
        <div className="stack">
          {(tasks.data ?? []).map((t) => (
            <div key={t.id} className="card listcard">
              <div className="head">
                <div>
                  <div className="name" style={{ fontSize: 14.5 }}>{t.title}</div>
                  <div className="sub">{t.kind} · {t.status}</div>
                </div>
              </div>
              {t.detail && <div style={{ fontSize: 13.5, marginTop: 6, lineHeight: 1.55 }}>{t.detail}</div>}
              <button
                className="btn soft small"
                style={{ marginTop: 10 }}
                onClick={async () => {
                  if (await act(setErr, () => api.submitPageTask(t.id))) tasks.reload();
                }}
              >
                Submit for approval
              </button>
            </div>
          ))}
          {(tasks.data ?? []).length === 0 && <div className="card empty">No page tasks. Logo and cover changes are prepared here for your approval — never applied alone.</div>}
        </div>
        <div className="card listcard" style={{ marginTop: 12 }}>
          <div className="field">
            <label>Kind</label>
            <select className="input" value={taskKind} onChange={(e) => setTaskKind(e.target.value)}>
              <option value="logo">Logo</option>
              <option value="cover">Cover</option>
              <option value="about">About / info</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="field">
            <label>Title</label>
            <input className="input" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
          </div>
          <div className="field">
            <label>Detail</label>
            <textarea className="input" value={taskDetail} onChange={(e) => setTaskDetail(e.target.value)} />
          </div>
          <button
            className="btn primary small"
            disabled={!taskTitle.trim()}
            onClick={async () => {
              const ok = await act(setErr, () => api.createPageTask(taskKind, taskTitle.trim(), taskDetail.trim()));
              if (ok) {
                setTaskTitle("");
                setTaskDetail("");
                tasks.reload();
              }
            }}
          >
            Create task
          </button>
        </div>
      </Section>

      <Section title="Automatic actions">
        <div className="note">
          Off by default. Even when on, complaints always wait for you — the assistant never handles an unhappy customer alone.
        </div>
        <div className="card listcard">
          {(autos.data ?? []).map((a) => (
            <div key={a.category} className="switchrow">
              <div style={{ fontSize: 14, fontWeight: 600 }}>{a.label}</div>
              <button
                className={`tgl ${a.enabled ? "on" : ""}`}
                aria-label={a.label}
                onClick={() => flip(a)}
              />
            </div>
          ))}
          {(autos.data ?? []).length === 0 && <div className="mut">No automatic-action settings returned by the engine.</div>}
        </div>
      </Section>

      <Section title="Audit log">
        <div className="card listcard">
          {(audit.data ?? []).slice(0, 30).map((a) => (
            <div key={a.id} style={{ padding: "7px 0", borderBottom: "1px solid rgba(120,145,185,.14)", fontSize: 13 }}>
              <strong>{a.actor}</strong> · {a.action}
              {a.detail && <div className="mut">{a.detail}</div>}
              <div className="mut">{dateOf(a.created_at)} {timeOf(a.created_at)}</div>
            </div>
          ))}
          {(audit.data ?? []).length === 0 && <div className="mut">Nothing logged yet.</div>}
        </div>
      </Section>
    </div>
  );
}

/* --------------------------------- hub --------------------------------- */

export default function Assistant() {
  const [tab, setTab] = React.useState<Tab>("Chat");
  return (
    <div>
      <NimbusNavBar
        variant="tabs"
        className="compact"
        ariaLabel="Assistant sections"
        items={TABS.map((t) => ({ label: t }))}
        activeIndex={TABS.indexOf(tab)}
        onChange={(i) => setTab(TABS[i])}
      />
      <div style={{ marginTop: 16 }}>
        {tab === "Chat" && <AssistantChat />}
        {tab === "Approvals" && <ApprovalsPanel />}
        {tab === "Knowledge" && <KnowledgePanel />}
        {tab === "Inbox" && <InboxPanel />}
        {tab === "Page" && <PagePanel />}
      </div>
    </div>
  );
}
