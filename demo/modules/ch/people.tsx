import { useMemo, useState } from "react";
import { MessageCircle, Undo2 } from "lucide-react";
import { Badge, Button, Card, Search, Segmented, Select } from "../ui";
import { DataTable, DetailModal, notify, useData } from "../kit";
import type { Column } from "../kit";
import { CONTACTS, CONVERSATIONS, ORDERS, PLATFORMS, SEGMENTS, contactOf, duplicatesOf, fuller, may, mergeContacts, orderTotal, ordersOf, unmergeContact } from "./data";
import type { Contact, Order, OrderStatus } from "./data";
import { PlatformBadge, dayTime, focusChat } from "./bits";

/**
 * ลูกค้า and ออเดอร์ Marketplace: who the customers are across channels, and
 * what they bought on the marketplaces — each a door back into the chat.
 */

const ALL_SEGMENTS = "ทุกกลุ่ม";

export function ContactsSection({ actingId, onOpenInbox }: { actingId: string; onOpenInbox: () => void }) {
  const version = useData();
  const [query, setQuery] = useState("");
  const [segment, setSegment] = useState(ALL_SEGMENTS);
  const [openId, setOpenId] = useState<string | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CONTACTS.filter((c) => (segment === ALL_SEGMENTS || c.segment === segment) && (!q || `${c.name} ${c.company} ${c.phone} ${c.email}`.toLowerCase().includes(q)));
  }, [version, query, segment]);

  const chatsOf = (id: string) => CONVERSATIONS.filter((c) => c.contactId === id);

  const columns: Column<Contact>[] = [
    {
      key: "name",
      header: "ลูกค้า",
      cell: (c) => (
        <div>
          <div className="font-medium text-slate-800 dark:text-slate-100">{c.name}</div>
          <div className="text-[12px] text-slate-500">{c.company || "ลูกค้ารายบุคคล"}</div>
        </div>
      ),
      sort: (a, b) => a.name.localeCompare(b.name, "th"),
    },
    { key: "segment", header: "กลุ่ม", cell: (c) => c.segment, sort: (a, b) => a.segment.localeCompare(b.segment, "th") },
    {
      key: "ids",
      header: "ช่องทาง",
      cell: (c) => (
        <div className="flex flex-wrap gap-1">
          {c.ids.map((i) => (
            <PlatformBadge key={`${i.platform}:${i.userId}`} platform={i.platform} real={c.real} />
          ))}
        </div>
      ),
    },
    { key: "phone", header: "โทรศัพท์", cell: (c) => c.phone || "—" },
    { key: "chats", header: "แชท", align: "right", cell: (c) => chatsOf(c.id).length, sort: (a, b) => chatsOf(a.id).length - chatsOf(b.id).length },
    {
      key: "dups",
      header: "",
      cell: (c) => (duplicatesOf(c.id).length > 0 ? <Badge tone="warn">อาจซ้ำ</Badge> : c.mergedFrom.length > 0 ? <Badge tone="info">รวมแล้ว</Badge> : null),
    },
  ];

  const open = openId ? contactOf(openId) : undefined;
  const canManage = may(actingId, "ดูแลแชท");

  return (
    <>
      <DataTable
        rows={rows}
        columns={columns}
        getId={(c) => c.id}
        onOpen={(c) => setOpenId(c.id)}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <Search value={query} onChange={setQuery} placeholder="ค้นชื่อ บริษัท โทร อีเมล" />
            <Select value={segment} onChange={setSegment} options={[ALL_SEGMENTS, ...SEGMENTS]} />
          </div>
        }
      />
      <DetailModal open={open !== undefined} title={open?.name ?? ""} onClose={() => setOpenId(null)}>
        {open && (
          <div className="space-y-4 p-5 text-[13px]">
            <div className="grid gap-2 sm:grid-cols-2">
              <Info label="บริษัท" value={open.company || "—"} />
              <Info label="กลุ่มลูกค้า" value={open.segment} />
              <Info label="โทรศัพท์" value={open.phone || "—"} />
              <Info label="อีเมล" value={open.email || "—"} />
            </div>
            <div>
              <div className="mb-1 text-[12px] font-medium text-slate-500">บัญชีบนแต่ละช่องทาง</div>
              <ul className="space-y-1">
                {open.ids.map((i) => (
                  <li key={`${i.platform}:${i.userId}`} className="flex items-center gap-2">
                    <PlatformBadge platform={i.platform} real={open.real} />
                    <span className="font-mono text-[11.5px] text-slate-500">{i.userId}</span>
                  </li>
                ))}
              </ul>
            </div>
            {open.mergedFrom.length > 0 && (
              <Card title="รวมมาจาก">
                <ul className="space-y-2 px-4 py-3">
                  {open.mergedFrom.map((m, i) => (
                    <li key={m.id} className="flex items-center gap-2">
                      <span className="flex-1">{m.name} · {m.ids.map((x) => PLATFORMS[x.platform].name).join(", ")}</span>
                      {i === open.mergedFrom.length - 1 && (
                        <Button
                          variant="secondary"
                          icon={<Undo2 size={14} />}
                          disabled={!canManage}
                          onClick={() => {
                            unmergeContact(open.id, actingId);
                            notify(`แยก ${m.name} กลับเป็นรายชื่อเดิมแล้ว`);
                          }}
                        >
                          แยกออก
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {duplicatesOf(open.id).length > 0 && (
              <Card title="อาจเป็นลูกค้าคนเดียวกัน">
                <ul className="space-y-2 px-4 py-3">
                  {duplicatesOf(open.id).map((d) => (
                    <li key={d.id} className="flex items-center gap-2">
                      <span className="flex-1">{d.name} · {d.ids.map((x) => PLATFORMS[x.platform].name).join(", ")} · {d.phone || d.email}</span>
                      <Button
                        variant="secondary"
                        disabled={!canManage}
                        onClick={() => {
                          const [keep, drop] = fuller(open, d) ? [open, d] : [d, open];
                          mergeContacts(keep.id, drop.id, actingId);
                          setOpenId(keep.id);
                          notify(`รวม ${drop.name} เข้ากับ ${keep.name} แล้ว`);
                        }}
                      >
                        รวมเป็น {fuller(open, d) ? open.name : d.name}
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            <div>
              <div className="mb-1 text-[12px] font-medium text-slate-500">แชท</div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {chatsOf(open.id).map((c) => (
                  <li key={c.id}>
                    <button
                      className="flex w-full items-center gap-2 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      onClick={() => {
                        focusChat(c.id);
                        setOpenId(null);
                        onOpenInbox();
                      }}
                    >
                      <MessageCircle size={14} className="text-slate-400" />
                      <PlatformBadge platform={c.platform} real={c.real} />
                      <span className="min-w-0 flex-1 truncate">{c.messages.at(-1)?.text}</span>
                      <Badge tone={c.status === "ปิดแล้ว" ? "idle" : "info"}>{c.status}</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {ordersOf(open.id).length > 0 && (
              <div className="text-[12px] text-slate-500">ออเดอร์ Marketplace {ordersOf(open.id).length} รายการ ดูได้ที่หน้าออเดอร์ Marketplace</div>
            )}
          </div>
        )}
      </DetailModal>
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11.5px] text-slate-500">{label}</div>
      <div className="text-slate-800 dark:text-slate-100">{value}</div>
    </div>
  );
}

const ORDER_VIEWS = ["ทั้งหมด", "รอชำระ", "รอจัดส่ง", "จัดส่งแล้ว", "สำเร็จ", "ยกเลิก"] as const;
const ORDER_TONE: Record<OrderStatus, "warn" | "info" | "ok" | "bad" | "idle"> = { รอชำระ: "warn", รอจัดส่ง: "info", จัดส่งแล้ว: "info", สำเร็จ: "ok", ยกเลิก: "bad" };

export function OrdersSection({ onOpenInbox }: { onOpenInbox: () => void }) {
  const version = useData();
  const [view, setView] = useState<(typeof ORDER_VIEWS)[number]>("ทั้งหมด");
  const [openId, setOpenId] = useState<string | null>(null);
  const rows = useMemo(() => ORDERS.filter((o) => view === "ทั้งหมด" || o.status === view).sort((a, b) => b.createdAt - a.createdAt), [version, view]);
  const counts = Object.fromEntries(ORDER_VIEWS.map((v) => [v, v === "ทั้งหมด" ? ORDERS.length : ORDERS.filter((o) => o.status === v).length]));

  const columns: Column<Order>[] = [
    { key: "id", header: "เลขคำสั่งซื้อ", cell: (o) => <span className="font-medium">{o.id}</span>, sort: (a, b) => a.id.localeCompare(b.id) },
    { key: "platform", header: "ร้าน", cell: (o) => <PlatformBadge platform={o.platform} /> },
    { key: "customer", header: "ลูกค้า", cell: (o) => contactOf(o.contactId)?.name ?? "—" },
    { key: "items", header: "สินค้า", cell: (o) => <span className="line-clamp-1">{o.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}</span> },
    { key: "total", header: "ยอดรวม", align: "right", cell: (o) => `${orderTotal(o).toLocaleString("th-TH")} ฿`, sort: (a, b) => orderTotal(a) - orderTotal(b) },
    { key: "status", header: "สถานะ", cell: (o) => <Badge tone={ORDER_TONE[o.status]} dot>{o.status}</Badge> },
    { key: "at", header: "สั่งเมื่อ", cell: (o) => dayTime(o.createdAt), sort: (a, b) => a.createdAt - b.createdAt },
  ];

  const open = ORDERS.find((o) => o.id === openId);
  const chatWith = (o: Order) => CONVERSATIONS.find((c) => c.contactId === o.contactId && c.platform === o.platform) ?? CONVERSATIONS.find((c) => c.contactId === o.contactId);

  return (
    <>
      <DataTable
        rows={rows}
        columns={columns}
        getId={(o) => o.id}
        onOpen={(o) => setOpenId(o.id)}
        toolbar={<Segmented options={ORDER_VIEWS} value={view} onChange={(v) => setView(v as typeof view)} counts={counts} />}
      />
      <DetailModal open={open !== undefined} title={open ? `คำสั่งซื้อ ${open.id}` : ""} onClose={() => setOpenId(null)}>
        {open && (
          <div className="space-y-3 p-5 text-[13px]">
            <div className="flex flex-wrap items-center gap-2">
              <PlatformBadge platform={open.platform} />
              <Badge tone={ORDER_TONE[open.status]} dot>{open.status}</Badge>
              <span className="text-slate-500">สั่งเมื่อ {dayTime(open.createdAt)}</span>
            </div>
            <div>ลูกค้า: {contactOf(open.contactId)?.name}</div>
            <table className="w-full text-[12.5px]">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="py-1">สินค้า</th>
                  <th className="py-1 text-right">จำนวน</th>
                  <th className="py-1 text-right">ราคา</th>
                </tr>
              </thead>
              <tbody>
                {open.items.map((i) => (
                  <tr key={i.sku} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-1.5">{i.name} <span className="text-slate-400">({i.sku})</span></td>
                    <td className="py-1.5 text-right tabular-nums">{i.qty}</td>
                    <td className="py-1.5 text-right tabular-nums">{(i.qty * i.price).toLocaleString("th-TH")} ฿</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="text-right font-semibold">รวม {orderTotal(open).toLocaleString("th-TH")} ฿</div>
            {open.tracking && <div>เลขพัสดุ {open.tracking}</div>}
            {chatWith(open) && (
              <Button
                icon={<MessageCircle size={14} />}
                onClick={() => {
                  focusChat(chatWith(open)!.id);
                  setOpenId(null);
                  onOpenInbox();
                }}
              >
                เปิดแชทกับลูกค้า
              </Button>
            )}
          </div>
        )}
      </DetailModal>
    </>
  );
}
