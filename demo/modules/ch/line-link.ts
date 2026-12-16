// การเชื่อม LINE OA ของโปรเจกต์นี้ — FITT Builder เขียนไฟล์นี้เมื่อกด "เชื่อม LINE" ในสตูดิโอ อย่าแก้เอง
// null = ยังไม่ได้เชื่อม: ช่อง LINE ในกล่องข้อความใช้ข้อมูลตัวอย่างเหมือนช่องทางอื่น
// กุญแจในไฟล์นี้ให้เดโมอ่านและตอบแชทของ OA นี้ผ่าน FITT Builder ได้ ใครเปิดเดโมนี้ได้ก็ใช้ได้ จึงควรเชื่อม OA ที่ใช้สำหรับเดโม

export type LineLink = {
  /** ที่อยู่ของ OA นี้บน FITT Builder */
  api: string;
  /** กุญแจของเดโม (FITT Builder เก็บไว้แค่ค่าแฮช) */
  key: string;
  /** ชื่อ LINE OA */
  name: string;
  /** LINE ID ของ OA เช่น @abc1234 */
  basicId: string;
};

export const LINE_LINK: LineLink | null = null;
