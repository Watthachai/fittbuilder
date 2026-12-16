import type { Module } from "./types";
import { SYSTEM_NAMES } from "./types";
import { PA } from "./hr/pa";
import { OM } from "./hr/om";
import { TM } from "./hr/tm";
import { PY } from "./hr/py";
import { MM } from "./logistics/mm";
import { PP } from "./logistics/pp";
import { SD } from "./logistics/sd";
import { WM } from "./logistics/wm";
import { FI } from "./finance/fi";
import { CO } from "./finance/co";
import { EX } from "./expense/ex";
import { EXA } from "./expense/exa";
import { CH } from "./chat/ch";
import { IMS } from "./quality/ims";
import { QM } from "./quality/qm";
import { EM } from "./quality/em";
import { CT } from "./automotive/ct";
import { IATF } from "./automotive/iatf";
import { TPM } from "./automotive/tpm";
import { SL } from "./trade/sl";
import { PU } from "./trade/pu";
import { IV } from "./trade/iv";
import { PE } from "./payroll/pe";
import { PR } from "./payroll/pr";
import { LV } from "./payroll/lv";

/**
 * Every module, in catalogue order. Mirrors `lib/skills/registry.ts` — modules are
 * dev-authored and live in the repo, so a module earns its place by compiling and
 * being tested, not by being configured.
 *
 * HR ships first because payroll cannot exist without personnel records: the
 * `provides`/`needs` contract has a real dependency to prove itself against from
 * the first build rather than three families of unrelated screens.
 */
// Catalogue order follows how an HR team grows into the system: records first,
// then the structure around them, then what people do with their time, then pay.
export const MODULES: Module[] = [PA, OM, TM, PY, MM, PP, SD, WM, FI, CO, EX, EXA, IMS, QM, EM, CT, IATF, TPM, SL, PU, IV, PE, PR, LV, CH];

/** Buyer-facing name for each family, in catalogue order. */
export const FAMILIES: { id: Module["family"]; name: string; blurb: string }[] = [
  { id: "hr", name: SYSTEM_NAMES.hr, blurb: "ทะเบียนพนักงานเป็นฐาน แล้วโครงสร้าง เวลา และเงินเดือนอ่านต่อจากที่เดียวกัน" },
  { id: "logistics", name: SYSTEM_NAMES.logistics, blurb: "แฟ้มวัสดุชุดเดียวเดินตั้งแต่ขอซื้อจนส่งของถึงลูกค้า" },
  { id: "finance", name: SYSTEM_NAMES.finance, blurb: "ลงบัญชีจากเอกสารที่ออกจริง จึงต้องมีฝั่งจัดซื้อและขายอยู่ด้วย" },
  { id: "expense", name: SYSTEM_NAMES.expense, blurb: "พนักงานส่งใบเสร็จจากเครื่อง LINE หรืออีเมล AI อ่านยอดให้ ตรวจคู่กับใบเสร็จแล้วส่งเบิก ฝ่ายบัญชีอนุมัติในขั้นเดียว และกันการเบิกซ้ำจากใบเสร็จเดิม" },
  { id: "quality", name: SYSTEM_NAMES.quality, blurb: "ISO 9001 และ ISO 14001 บนระบบบริหารบูรณาการชุดเดียว ตรวจของและสิ่งแวดล้อมจากงานจริงของฝั่งจัดซื้อ ผลิต และขาย" },
  { id: "automotive", name: SYSTEM_NAMES.automotive, blurb: "Core Tools ข้อกำหนดเพิ่มเติมของ IATF 16949 และการบำรุงรักษาเครื่องจักร ผูกกับการผลิตจริง ต่อยอดจากระบบมาตรฐาน ISO จึงต้องมีระบบนั้นและฝั่งจัดซื้อ ผลิต ขาย" },
  { id: "trade", name: SYSTEM_NAMES.trade, blurb: "ออกใบเสนอราคา ใบแจ้งหนี้ ใบเสร็จ สั่งซื้อ รับสินค้า และบันทึกค่าใช้จ่ายจากสมุดเอกสารเล่มเดียว สต๊อกตัดตามเอกสารจริง ยอดค้างรับค้างจ่ายรู้ทุกวัน" },
  { id: "payroll", name: SYSTEM_NAMES.payroll, blurb: "ทะเบียนพนักงานของระบบเงินเดือนเอง รอบเงินเดือนรายเดือนและรายวันคิดประกันสังคมและภาษีจริง ได้สลิป ไฟล์โอนเงิน ภ.ง.ด.1 สปส.1-10 และ 50 ทวิ พร้อมใบลาและวันหยุด" },
  { id: "chat", name: SYSTEM_NAMES.chat, blurb: "แชทจาก LINE, Facebook, Instagram, TikTok, Shopee และ Lazada ในกล่องเดียว รู้ว่าแชทไหนใกล้เกินเวลาที่แพลตฟอร์มให้ตอบ แจกงานอัตโนมัติ และในโปรเจกต์เชื่อม LINE OA จริงได้" },
];

export function getModule(id: string | null | undefined): Module | undefined {
  if (!id) return undefined;
  return MODULES.find((m) => m.id === id);
}

/** The modules of one family, in catalogue order. */
export function modulesOf(family: Module["family"]): Module[] {
  return MODULES.filter((m) => m.family === family);
}
