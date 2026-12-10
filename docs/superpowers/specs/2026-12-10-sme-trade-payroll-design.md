# Two SME systems in the marketplace: ขาย ซื้อ สต๊อก · Payroll

## Why

A team lead will present FITT Builder to customers who run their business on an SME
cloud-accounting product (sales documents, purchasing, stock, and a separate payroll
app). He asked for two marketplace systems shaped the way those customers already
work: **งานขาย ซื้อ สต๊อก** and **งาน Payroll**. The owner walked the real product's
menus with us (read-only, 10 Dec 2026) and asked for every menu, in detail, with every
button working.

## Decisions taken with the owner

- Two new marketplace families, split exactly as the team lead asked.
- Every menu of the source product that belongs to these two areas; accounting books
  (journals, financial statements, VAT returns) stay out — not in the split.
- FITT's look and name only. No brand, logo or wording copied from the source product;
  document names are the Thai legal ones every SME product uses.
- Sample data is invented. Nothing of the customer account we read is reused.
- Every button works: documents convert into each other, stock moves with documents,
  payroll calculates Thai SSO and withholding tax for real.

## Family `trade` — งานขาย ซื้อ สต๊อก

One base module owns the shared records (contacts, products, warehouses, every
document and every stock movement) so a sale, a purchase and a stock count read the
same list. The other two read it.

| id | name | sections (keyFeatures) |
|---|---|---|
| `sl` | งานขาย (base, overview) | ใบเสนอราคา · ใบวางบิล · ใบแจ้งหนี้/ใบกำกับภาษี · ใบเสร็จรับเงิน · ขายเงินสด · ใบลดหนี้ · ใบเพิ่มหนี้ · สมุดรายชื่อ · รายงานขาย |
| `pu` | ซื้อและค่าใช้จ่าย (overview) | ใบสั่งซื้อ · ใบรับสินค้า · ค่าใช้จ่าย · หัก ณ ที่จ่าย · ใบสำคัญจ่าย · ทะเบียนสินทรัพย์ · รายงานซื้อและภาษี |
| `iv` | สินค้าและสต๊อก (overview) | สินค้าและบริการ · คลังสินค้า · โอนสินค้า · ปรับยอดสต๊อก · สินค้าใกล้หมด · ความเคลื่อนไหวสต๊อก |

Rules:
- Numbers: prefix + `YYYYMMDD` + 4-digit running number per prefix per day
  (QT, BL, IV, RE, CA, CN, DN, PO, RI, EXP, WT, PAY, TR, ADJ).
- Totals: lines (qty × price), document discount (% or baht), price excluding or
  including VAT, VAT 7% on/off, withholding tax 1/1.5/2/3/5% of the pre-VAT amount,
  amount to pay = total − withholding. Satang rounding per figure.
- Sales flow: quotation (รออนุมัติ → อนุมัติ/ไม่อนุมัติ → ดำเนินการแล้ว) → billing
  note / invoice / cash sale, also in instalments (n parts by %) and with a deposit
  that the final document deducts. Billing note: รอวางบิล → วางบิลแล้ว → combined
  receipt. Invoice: ค้างรับ → ชำระบางส่วน/ชำระแล้ว via receipts, overdue from its due
  date, credit/debit notes against it. Receipt records method (cash, transfer,
  cheque, card), fee and withholding. Every document prints on A4 with the amount
  in words, can be duplicated, voided with a reason, and exported to Excel.
- Purchasing: PO (approve) → receiving (stock in, payable) → payment voucher that
  pays several receivings/expenses of one supplier, withholding certificates (50 ทวิ,
  ภ.ง.ด.3/53). Expenses carry a category from the source product's list (ค่าใช้จ่าย /
  ต้นทุน / สินทรัพย์ groups); an asset-group expense can be registered as an asset.
  Assets depreciate straight-line monthly.
- Stock: product types บริการ / ไม่นับสต็อก / นับสต็อก, several units, opening balance,
  minimum quantity. On-hand per warehouse = sum of movements (invoice and cash sale
  out, credit note return in, receiving in, transfer, adjustment). Moving-average
  cost from receivings. A sale beyond stock is refused for counted products.
- Reports: sales summary, by product/customer/salesperson, billing, collections,
  receivables by document with ageing, sales VAT; purchases, receivings, expenses by
  category, payments, payables, purchase VAT, withholding (ภ.ง.ด.3/53); stock summary.

## Family `payroll` — งาน Payroll

| id | name | sections |
|---|---|---|
| `pe` | พนักงานและองค์กร (base, overview) | รายชื่อพนักงาน · โครงสร้างองค์กร · ความเคลื่อนไหวพนักงาน · นำเข้าข้อมูลพนักงาน |
| `pr` | เงินเดือนและค่าจ้าง (overview) | รอบเงินเดือน/ค่าจ้าง · ปรับเพิ่ม/ปรับลด · สลิปเงินเดือน · ภ.ง.ด.1 และ 50 ทวิ · ประกันสังคมและกองทุน · รายงานเงินเดือน · ตั้งค่าเงินเดือน |
| `lv` | การลาและวันหยุด | รายละเอียดการลา · วันลาคงเหลือ · ประเภทการลา · ปฏิทินวันหยุด |

Rules:
- Employee record as the source product keeps it (Thai/English names, ID card,
  employment, probation, pay type monthly/daily, SSO, welfare fund, tax condition
  (1)(2)(3), bank). Its own employee list — not the HR family's.
- Run: monthly or daily, period, pay date; per person base pay (salary, or day rate ×
  days), additions and deductions from a master of 26 additions and 13 deductions with
  their tax treatment (มาตรา 40(1) or none). SSO 5% of wages between 1,650 and 17,500
  (max 875, 2026 ceiling), employer the same. Withholding by annualising: 50% expenses
  up to 100,000, personal allowance 60,000, SSO, extra allowances, then the progressive
  rates. Net = gross − SSO − tax − deductions. Status ร่าง → อนุมัติ → ชำระเงินแล้ว.
- Out of a run: payslips (print), bank transfer file, ภ.ง.ด.1 per month, 50 ทวิ per
  person per year, สปส.1-10 per month, กท.20ก per year; the welfare fund (สกล.3) is set
  up but starts 1 Jan 2027, as the law now says.
- Leave: types with yearly days, requests (รออนุมัติ/อนุมัติ/ไม่อนุมัติ), balances, a
  holiday calendar and working days.

## Not in this change

Accounting books and statements, bank reconciliation, e-filing, LINE/e-mail sending,
an employee self-service app.

## Tests

Data rules first (vitest, hand-worked figures): numbering, totals with discount /
inclusive VAT / withholding, conversions and statuses, stock on hand and average cost,
payment allocation, SSO and progressive tax, run totals, leave balances. The catalogue
tests already hold every module to its keyFeatures and imports. Then the browser: every
section opened, every action pressed once on /erp.
