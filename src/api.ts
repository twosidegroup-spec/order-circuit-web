// Engine API client — a faithful mirror of the Android app's EngineApi
// (android-app/.../data/Api.kt): same base URL, same endpoints, same
// Bearer-token auth, same warm-up behaviour for the sleeping free-tier
// engine, and the same human error messages.

export const ENGINE_URL = "https://order-circuit-engine.onrender.com";

const TOKEN_KEY = "oc_token";

export const loadToken = () => localStorage.getItem(TOKEN_KEY);
export const saveToken = (t: string) => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
  code?: number;
  constructor(message: string, code?: number) {
    super(message);
    this.code = code;
  }
}

function humanHttpError(code: number, detail: string): string {
  if (code === 401) return "That password doesn't match. Please check it and try again.";
  if (code === 409 && /already set up/i.test(detail)) return "Password already set — log in with it.";
  if (code === 409 && /not set up/i.test(detail)) return "No password has been set yet — set your password first.";
  if (code === 403) return "The engine refused this request. Please try again.";
  if (code === 400 && detail && detail.length <= 120) return detail;
  if (code >= 500) return "The engine ran into a problem. Please try again in a moment.";
  if (detail && detail.length <= 120) return detail;
  return `Something went wrong (error ${code}). Please try again.`;
}

async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

/**
 * Ping GET /health until the engine answers or the ~110s budget runs out —
 * the same patience the Android app shows while the hosted engine wakes.
 * Calls onWakeChange(true) while waiting so the UI can show the state.
 */
export async function warmUp(onWakeChange?: (waking: boolean) => void): Promise<boolean> {
  const deadline = Date.now() + 110_000;
  let pause = 2000;
  let announced = false;
  while (true) {
    let awake = false;
    try {
      const r = await fetchWithTimeout(`${ENGINE_URL}/health`, { method: "GET" }, 60_000);
      awake = r.ok;
    } catch {
      awake = false;
    }
    if (awake) {
      if (announced) onWakeChange?.(false);
      return true;
    }
    if (!announced) {
      onWakeChange?.(true);
      announced = true;
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      onWakeChange?.(false);
      return false;
    }
    await new Promise((res) => setTimeout(res, Math.min(pause, remaining)));
    pause = Math.min(pause * 2, 8000);
  }
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  auth = true,
): Promise<T> {
  let token: string | null = null;
  if (auth) token = loadToken();
  let resp: Response;
  try {
    resp = await fetchWithTimeout(
      ENGINE_URL + path,
      {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      },
      120_000,
    );
  } catch {
    throw new ApiError(
      "Couldn't reach the engine. It may still be waking up — please try again in a few seconds.",
    );
  }
  const text = await resp.text();
  if (!resp.ok) {
    let detail = text;
    try {
      detail = (JSON.parse(text)?.detail as string) ?? text;
    } catch {
      /* keep raw text */
    }
    throw new ApiError(humanHttpError(resp.status, (detail ?? "").trim()), resp.status);
  }
  return (text ? JSON.parse(text) : null) as T;
}

// ---------------------------------------------------------------------------
// Types (mirror the engine JSON the Android models describe)
// ---------------------------------------------------------------------------

export interface Product {
  id: number; name: string; sku: string | null; price_taka: number;
  stock: number; low_stock_threshold: number; low_stock: boolean;
  scan_code: string | null; code_generated: boolean; cost_taka: number | null;
}

export interface OrderSummary {
  id: number; customer_name: string; customer_phone: string; source: string;
  status: string; flag_reason: string | null; total_taka: number;
  created_at: string | null; paid_taka: number; payment_status: string;
}

export interface DeliveryInfo {
  id: number; order_id: number; status: string; provider_name: string | null;
  provider_kind: string | null; delivery_charge_taka: number;
  cod_amount_taka: number; cod_collected: boolean;
  external_consignment_id: string | null; courier_name: string;
  courier_phone: string; booking_error: string | null;
}

export interface OrderItem {
  product_name: string; sku: string | null; qty: number;
  unit_price_taka: number; line_total_taka: number; unit_cost_taka: number | null;
}

export interface TrailStep { step: string; status: string; detail: string; at: string | null }

export interface OrderDetail extends OrderSummary {
  customer_address: string; customer_thana: string; customer_district: string;
  items: OrderItem[]; circuit_trail: TrailStep[];
  invoice: { number: string } | null; delivery: DeliveryInfo | null;
}

export interface Provider {
  id: number; name: string; kind: string; is_default: boolean;
  connected: boolean; credential_fields: string[];
  credentials_set: Record<string, boolean>;
}

export interface Zone { id: number; name: string; charges: { provider_id: number; charge_taka: number }[] }

export interface AnalyticsToday {
  date: string; revenue_taka: number; profit_taka: number;
  profit_partial: boolean; profit_items_counted: number; profit_items_total: number;
  orders_today: number; deliveries_completed: number; items_sold: number;
}

export interface AnalyticsDay {
  date: string; revenue_taka: number; orders: number; items_sold: number;
  deliveries_completed: number; profit_taka: number;
}

export interface Analytics { days: number; today: AnalyticsToday; series: AnalyticsDay[] }

export interface Dashboard {
  today: {
    date: string; orders_count: number; orders_done: number; orders_flagged: number;
    revenue_taka: number; items_sold: number;
    low_stock: { name: string; stock: number }[];
    [k: string]: unknown;
  };
  unread_alerts: number; products_count: number; orders_total: number;
}

export interface PaymentItem {
  id: number; order_id: number | null; amount_taka: number; source: string;
  sender_phone: string; trxid: string | null; status: string; created_at: string | null;
}

export interface ChannelState { id: string; label: string; connected: boolean; note: string }
export interface TeamStatus {
  channels: ChannelState[]; pending_approvals: number; open_conversations: number;
  flagged_conversations: number; new_comments: number;
}
export interface KnowledgeItem { id: number; title: string; body: string; category: string }
export interface ChatLine { id: number; sender: string; body: string; delivery: string; at: string | null }
export interface ConversationItem {
  id: number; channel: string; customer_ref: string; customer_name: string;
  state: string; collected: Record<string, string>; summary: string;
  flagged: boolean; flag_reason: string; order_id: number | null;
  messages?: ChatLine[];
}
export interface CommentItem {
  id: number; author_name: string; body: string; classification: string;
  status: string; created_at: string | null;
}
export interface ApprovalItem {
  id: number; assistant: string; kind: string; category: string; title: string;
  body: string; note: string; status: string; result: string;
}
export interface PostDraftItem {
  id: number; title: string; caption: string; product_id: number | null;
  status: string; scheduled_for: string | null;
}
export interface PageTaskItem { id: number; kind: string; title: string; detail: string; status: string }
export interface AutoSettingItem { category: string; label: string; enabled: boolean }
export interface AuditItem { id: number; actor: string; action: string; detail: string; created_at: string | null }
export interface InboxSummary {
  pending_approvals: number; open_conversations: number; flagged_conversations: number;
  new_comments: number;
  latest: { conversation_id: number; customer: string; channel: string; state: string; flagged: boolean; last_customer_message: string }[];
}

// ---------------------------------------------------------------------------
// Endpoints (identical paths to the Android app)
// ---------------------------------------------------------------------------

export const api = {
  setup: (password: string, setupToken?: string) =>
    request<{ ok: boolean; token: string }>("POST", "/api/setup",
      { password, ...(setupToken ? { setup_token: setupToken } : {}) }, false),
  login: (password: string) =>
    request<{ ok: boolean; token: string }>("POST", "/api/login", { password }, false),
  authCheck: () => request<{ ok: boolean }>("GET", "/api/auth/check"),

  dashboard: () => request<Dashboard>("GET", "/api/dashboard"),
  analytics: (days: 7 | 30) => request<Analytics>("GET", `/api/analytics?days=${days}`),

  orders: () => request<OrderSummary[]>("GET", "/api/orders"),
  orderDetail: (id: number) => request<OrderDetail>("GET", `/api/orders/${id}`),
  createOrder: (body: unknown) => request<unknown>("POST", "/api/orders", body),

  products: () => request<Product[]>("GET", "/api/products"),
  saveProduct: (p: {
    id?: number; name: string; sku: string | null; price_taka: number;
    cost_taka: number | null; stock: number; low_stock_threshold: number;
  }) => {
    const { id, ...body } = p;
    return id
      ? request<Product>("PUT", `/api/products/${id}`, body)
      : request<Product>("POST", "/api/products", body);
  },
  deleteProduct: (id: number) => request<unknown>("DELETE", `/api/products/${id}`),
  adjustStock: (id: number, qtyDelta: number) =>
    request<Product>("POST", `/api/products/${id}/stock`, { qty: qtyDelta }),

  providers: () => request<Provider[]>("GET", "/api/delivery/providers"),
  zones: () => request<Zone[]>("GET", "/api/delivery/zones"),
  deliveries: () =>
    request<(DeliveryInfo & { customer_name: string })[]>("GET", "/api/deliveries"),
  bookDelivery: (orderId: number, body: unknown) =>
    request<DeliveryInfo>("POST", `/api/orders/${orderId}/delivery/book`, body),
  dispatchDelivery: (deliveryId: number) =>
    request<DeliveryInfo>("POST", `/api/deliveries/${deliveryId}/dispatch`, {}),
  setDeliveryStatus: (deliveryId: number, status: string, codCollected?: boolean) =>
    request<DeliveryInfo>("POST", `/api/deliveries/${deliveryId}/status`,
      { status, ...(codCollected !== undefined ? { cod_collected: codCollected } : {}) }),
  refreshDeliveryStatus: (deliveryId: number) =>
    request<DeliveryInfo>("POST", `/api/deliveries/${deliveryId}/refresh-status`),

  payments: (unmatchedOnly = false) =>
    request<PaymentItem[]>("GET", `/api/payments${unmatchedOnly ? "?unmatched_only=true" : ""}`),
  assignPayment: (paymentId: number, orderId: number) =>
    request<unknown>("POST", `/api/payments/${paymentId}/assign`, { order_id: orderId }),
  disputePayment: (paymentId: number) =>
    request<unknown>("POST", `/api/payments/${paymentId}/dispute`),
  manualPayment: (orderId: number, amount: number, note: string) =>
    request<unknown>("POST", `/api/orders/${orderId}/payments`, { amount_taka: amount, note }),

  teamStatus: () => request<TeamStatus>("GET", "/api/assistants/status"),
  inboxSummary: () => request<InboxSummary>("GET", "/api/assistants/inbox-summary"),
  knowledge: () => request<KnowledgeItem[]>("GET", "/api/assistants/knowledge"),
  saveKnowledge: (id: number | null, title: string, body: string, category: string) =>
    id
      ? request<unknown>("PUT", `/api/assistants/knowledge/${id}`, { title, body, category })
      : request<unknown>("POST", "/api/assistants/knowledge", { title, body, category }),
  deleteKnowledge: (id: number) => request<unknown>("DELETE", `/api/assistants/knowledge/${id}`),
  conversations: () => request<ConversationItem[]>("GET", "/api/assistants/conversations"),
  conversation: (id: number) => request<ConversationItem>("GET", `/api/assistants/conversations/${id}`),
  closeConversation: (id: number) => request<unknown>("POST", `/api/assistants/conversations/${id}/close`),
  testMessage: (text: string) =>
    request<Record<string, unknown>>("POST", "/api/assistants/test-message",
      { text, customer_name: "Test Customer" }),
  comments: () => request<CommentItem[]>("GET", "/api/assistants/comments"),
  approvals: (status = "PENDING") =>
    request<ApprovalItem[]>("GET", `/api/assistants/approvals?status=${status}`),
  approveItem: (id: number, editedBody?: string) =>
    request<ApprovalItem>("POST", `/api/assistants/approvals/${id}/approve`,
      editedBody ? { body: editedBody } : {}),
  rejectItem: (id: number) =>
    request<ApprovalItem>("POST", `/api/assistants/approvals/${id}/reject`),
  postDrafts: () => request<PostDraftItem[]>("GET", "/api/assistants/post-drafts"),
  createPostDraft: (body: unknown) => request<unknown>("POST", "/api/assistants/post-drafts", body),
  submitPostDraft: (id: number) => request<unknown>("POST", `/api/assistants/post-drafts/${id}/submit`),
  deletePostDraft: (id: number) => request<unknown>("DELETE", `/api/assistants/post-drafts/${id}`),
  pageTasks: () => request<PageTaskItem[]>("GET", "/api/assistants/page-tasks"),
  createPageTask: (kind: string, title: string, detail: string) =>
    request<unknown>("POST", "/api/assistants/page-tasks", { kind, title, detail }),
  submitPageTask: (id: number) => request<unknown>("POST", `/api/assistants/page-tasks/${id}/submit`),
  autoSettings: () => request<AutoSettingItem[]>("GET", "/api/assistants/auto-settings"),
  setAutoSetting: (category: string, enabled: boolean) =>
    request<unknown>("PUT", `/api/assistants/auto-settings/${category}`, { enabled }),
  auditLog: () => request<AuditItem[]>("GET", "/api/assistants/audit"),
};

// Formatting helpers shared by screens.
export const taka = (n: number) => `৳${n.toLocaleString("en-US")}`;

export function timeOf(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso.endsWith("Z") || iso.includes("+") ? iso : iso + "Z");
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function dateOf(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso.endsWith("Z") || iso.includes("+") ? iso : iso + "Z");
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
