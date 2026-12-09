import { readerAt } from "@/demo/modules/ex/reader";

/**
 * The product's receipt reader: same route, same origin as the page. A project's
 * preview uses the module's own reader (demo/modules/ex/reader.ts), whose
 * absolute address the studio moves to the origin serving it.
 */
export const readReceiptOnline = readerAt("/api/erp/receipt-reading");
