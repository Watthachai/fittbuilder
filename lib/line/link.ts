/**
 * The file a project made from the chat module keeps its LINE link in. No
 * server imports: the studio writes it in the browser when someone connects.
 */

/** What a project's demo needs to reach its OA through FITT Builder. */
export type LineLink = { api: string; key: string; name: string; basicId: string };

/** Where a project made from the chat module keeps its link to LINE. */
export const LINE_LINK_PATH = "src/modules/ch/line-link.ts";

/**
 * The project's `src/modules/ch/line-link.ts`. With no link it is exactly the
 * file the module ships (a test holds the two together), so disconnecting puts
 * the project back as it was made. Every value goes in through JSON.stringify.
 */
export function lineLinkSource(link: LineLink | null): string {
  const value =
    link === null
      ? "null"
      : `{\n  api: ${JSON.stringify(link.api)},\n  key: ${JSON.stringify(link.key)},\n  name: ${JSON.stringify(link.name)},\n  basicId: ${JSON.stringify(link.basicId)},\n}`;
  return `// การเชื่อม LINE OA ของโปรเจกต์นี้ — FITT Builder เขียนไฟล์นี้เมื่อกด "เชื่อม LINE" ในสตูดิโอ อย่าแก้เอง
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

export const LINE_LINK: LineLink | null = ${value};
`;
}
