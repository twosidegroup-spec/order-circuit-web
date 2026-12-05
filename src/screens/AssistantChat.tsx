import * as React from "react";
import { api, taka } from "../api";

interface Msg {
  text: string;
  me: boolean;
  copy?: boolean;
}

const SUGGESTIONS = [
  "How are sales today?",
  "What is my profit today?",
  "Any low stock?",
  "Any deliveries pending?",
  "Who still has unpaid orders?",
  "How was this week?",
  "What to say when a customer asks the price?",
  "Any new DMs or approvals?",
];

/** Client-side answers composed from live engine data — the same routing
 *  the Android Assistant.kt uses (there is no ask endpoint on the engine). */
async function answer(raw: string): Promise<Msg[]> {
  const input = raw.toLowerCase();
  const bot = (text: string, copy = false): Msg => ({ text, me: false, copy });
  const has = (...words: string[]) => words.some((w) => input.includes(w));
  try {
    // Reply coach
    if (has("what to say", "what should i say", "reply", "answer the customer", "কী বলব", "কি বলব", "উত্তর", "রিপ্লাই")) {
      if (has("price", "দাম"))
        return [
          bot("আসসালামু আলাইকুম! [product]-এর দাম ৳___। অর্ডার করতে নাম, মোবাইল নম্বর আর ঠিকানা পাঠিয়ে দিন।", true),
          bot("Hello! The price of [product] is ৳___. To order, please send your name, mobile number and address.", true),
        ];
      if (has("delivery charge", "ডেলিভারি চার্জ", "charge"))
        return [
          bot("ডেলিভারি চার্জ ৳___। সারা দেশে ক্যাশ অন ডেলিভারি আছে — পণ্য হাতে পেয়ে টাকা দেবেন।", true),
          bot("The delivery charge is ৳___. Cash on delivery is available — you pay when the product is in your hands.", true),
        ];
      if (has("delivery time", "কতদিন", "দেরি", "time"))
        return [
          bot("অর্ডারের পর সাধারণত ২–৩ কর্মদিবসে ডেলিভারি পেয়ে যাবেন। দেরি হলে আমরা নিজে থেকে জানিয়ে দেব, চিন্তা করবেন না।", true),
          bot("Delivery usually takes 2–3 working days after ordering. If there is any delay, we will let you know ourselves.", true),
        ];
      if (has("discount", "ছাড়", "কমাও", "dam kom"))
        return [
          bot("দুঃখিত, এই দামটাই আমাদের সেরা দাম — মানের সঙ্গে কোনো আপস করি না। তবে অর্ডার কনফার্ম করলে ডেলিভারিতে সর্বোচ্চ চেষ্টা করব সুবিধা দিতে।", true),
          bot("Sorry, this is already our best price — we never compromise on quality. Confirm your order and we will do our best on the delivery side.", true),
        ];
      if (has("cod", "cash on", "ক্যাশ অন"))
        return [
          bot("জি, ক্যাশ অন ডেলিভারি আছে। পণ্য হাতে পেয়ে চেক করে তারপরই টাকা দেবেন। অর্ডার করতে নাম, নম্বর আর ঠিকানা পাঠান।", true),
          bot("Yes, cash on delivery is available. Check the product in your hands first, then pay. To order, send your name, number and address.", true),
        ];
      if (has("confirm", "কনফার্ম"))
        return [
          bot("আপনার অর্ডারটি কনফার্ম হয়েছে। অর্ডার নম্বর #___। শীঘ্রই কুরিয়ারে পাঠিয়ে দেওয়া হবে — ধন্যবাদ আমাদের সঙ্গে থাকার জন্য!", true),
          bot("Your order is confirmed. Order number #___. It will be handed to the courier very soon — thank you for shopping with us!", true),
        ];
      if (has("complaint", "অভিযোগ", "ভাঙা", "নষ্ট"))
        return [
          bot("খুবই দুঃখিত এই অভিজ্ঞতার জন্য। অনুগ্রহ করে পণ্যটির একটা ছবি পাঠান — আমরা যাচাই করে বদলি বা সমাধানের ব্যবস্থা করে দিচ্ছি।", true),
          bot("We are really sorry about this. Please send a photo of the product — we will check it and arrange a replacement or a solution.", true),
        ];
      return [
        bot("I have ready-made reply suggestions for: price, delivery charge, delivery time, discount, cash on delivery, order confirmation, and complaints. Ask me e.g. \"what to say about the price?\""),
      ];
    }
    // Assistant team / inbox
    if (has("dm", "message", "মেসেজ", "customer said", "কাস্টমার", "approval", "approve", "অনুমোদন", "inbox", "ইনবক্স", "comment", "কমেন্ট")) {
      const s = await api.inboxSummary();
      const lines = [
        `DM Manager: ${s.open_conversations} open conversations, ${s.flagged_conversations} flagged for you. ${s.pending_approvals} actions wait in the Approval Queue, ${s.new_comments} new comments.`,
      ];
      if (s.latest.length > 0) {
        lines.push("Latest from customers:");
        s.latest.slice(0, 5).forEach((it) =>
          lines.push(`• ${it.customer} (${it.channel}): ${it.last_customer_message}`)
        );
      }
      lines.push("Open the Approvals tab here in Assistant to read, approve or answer.");
      return [bot(lines.join("\n"))];
    }
    // Stock
    if (has("stock", "স্টক")) {
      const products = await api.products();
      const match = products.find(
        (p) => p.name.trim() !== "" && input.includes(p.name.toLowerCase())
      );
      if (match)
        return [
          bot(`${match.name}: ${match.stock} in stock · price ${taka(match.price_taka)} · code ${match.sku ?? match.scan_code ?? "—"}`),
        ];
      const low = products.filter((p) => p.low_stock);
      if (low.length > 0)
        return [bot("Low stock right now:\n" + low.map((p) => `• ${p.name} — only ${p.stock} left`).join("\n"))];
      return [bot(`All products are above their low-stock levels. ${products.length} products in the catalogue.`)];
    }
    // Profit
    if (has("profit", "লাভ")) {
      const t = (await api.analytics(7)).today;
      const msgs = [bot(`Today's profit: ${taka(t.profit_taka)} from ${t.orders_today} orders.`)];
      if (t.profit_partial)
        msgs.push(bot("Note: some sold items have no cost price yet, so this profit counts only the costed items."));
      return msgs;
    }
    // Today
    if (has("today", "আজ")) {
      const t = (await api.analytics(7)).today;
      return [
        bot(`Today so far: revenue ${taka(t.revenue_taka)} · ${t.orders_today} orders · ${t.items_sold} items sold · ${t.deliveries_completed} deliveries completed.`),
      ];
    }
    // Deliveries pending
    if (has("deliver", "ডেলিভারি")) {
      const deliveries = await api.deliveries();
      const ready = deliveries.filter((d) => d.status === "READY");
      const inTransit = deliveries.filter((d) => d.status === "IN_TRANSIT").length;
      const lines = [`${ready.length} deliveries waiting for your Send tap · ${inTransit} in transit.`];
      ready.slice(0, 5).forEach((d) => lines.push(`• Order #${d.order_id} — READY`));
      return [bot(lines.join("\n"))];
    }
    // Unpaid
    if (has("unpaid", "due", "বাকি", "পাওনা")) {
      const unpaid = (await api.orders()).filter((o) => o.payment_status !== "PAID");
      const totalDue = unpaid.reduce((a, o) => a + (o.total_taka - o.paid_taka), 0);
      const lines = [`${unpaid.length} unpaid orders · total due ${taka(totalDue)}.`];
      unpaid.slice(0, 5).forEach((o) => lines.push(`• #${o.id} ${o.customer_name} — due ${taka(o.total_taka - o.paid_taka)}`));
      return [bot(lines.join("\n"))];
    }
    // Week
    if (has("week", "7 day", "সপ্তাহ")) {
      const a = await api.analytics(7);
      const revenue = a.series.reduce((x, d) => x + d.revenue_taka, 0);
      const orders = a.series.reduce((x, d) => x + d.orders, 0);
      return [bot(`Last 7 days: revenue ${taka(revenue)} from ${orders} orders.`)];
    }
    return [
      bot(
        "I can answer from your live shop data:\n• \"How are sales today?\"\n• \"What is my profit today?\"\n• \"How much stock of [product] is left?\" (or just \"stock\" for low stock)\n• \"Any deliveries pending?\"\n• \"Who still has unpaid orders?\"\n• \"How was this week?\"\n• \"What to say when a customer asks the price?\" — I will give you a copy-ready reply."
      ),
    ];
  } catch (e) {
    return [bot(`I couldn't reach the engine just now: ${e instanceof Error ? e.message : "unknown error"}`)];
  }
}

export default function AssistantChat() {
  const [msgs, setMsgs] = React.useState<Msg[]>([
    {
      text: "Ask me about today's sales, profit, stock, deliveries or dues — or ask \"what to say\" and I will draft a customer reply you can copy.",
      me: false,
    },
  ]);
  const [input, setInput] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const logRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setInput("");
    setMsgs((m) => [...m, { text: q, me: true }]);
    setBusy(true);
    const replies = await answer(q);
    setMsgs((m) => [...m, ...replies]);
    setBusy(false);
  }

  return (
    <div>
      <div className="chatlog" ref={logRef} style={{ maxHeight: "52dvh", overflowY: "auto", paddingRight: 2 }}>
        {msgs.map((m, i) => (
          <div
            key={i}
            className={`bubble ${m.me ? "me" : "bot"}`}
            title={m.copy ? "Tap to copy" : undefined}
            style={m.copy ? { cursor: "copy" } : undefined}
            onClick={() => {
              if (m.copy) navigator.clipboard?.writeText(m.text).catch(() => {});
            }}
          >
            {m.text}
            {m.copy && <div style={{ fontSize: 10.5, opacity: 0.65, marginTop: 4 }}>Tap to copy</div>}
          </div>
        ))}
        {busy && <div className="bubble bot">Checking your shop…</div>}
      </div>
      <form
        className="chatbar"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input
          className="input"
          placeholder="Ask about your shop…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button className="btn primary" type="submit" disabled={busy || !input.trim()}>
          Ask
        </button>
      </form>
      <div className="sugchips">
        {SUGGESTIONS.map((s) => (
          <button key={s} onClick={() => send(s)}>
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
