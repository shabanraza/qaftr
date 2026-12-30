import { describe, expect, it } from "bun:test";
import { fromBase64, utf8 } from "./bytes";
import { decodeQrTlv, encodeQrTlv } from "./qr";

const base = {
  vatNumber: "399999999900003",
  timestamp: "2026-12-30T10:00:00",
  totalWithVat: "115.00",
  vatTotal: "15.00",
  invoiceHash: "h",
  signature: "s",
  publicKey: new Uint8Array(88),
};

// Observed live on the ZATCA sandbox (30 Dec 2026): a one-byte length above 127
// is refused with QRCODE_INVALID, and the QR ZATCA puts on a cleared invoice
// writes a 160-byte seller name as 01 81 A0.
describe("QR values longer than 127 bytes", () => {
  it("writes the length the way ZATCA does", () => {
    const bytes = fromBase64(encodeQrTlv({ ...base, sellerName: "ش".repeat(80) }));
    expect([...bytes.slice(0, 3)]).toEqual([0x01, 0x81, 0xa0]);
  });

  it("keeps the single length byte up to 127", () => {
    const bytes = fromBase64(encodeQrTlv({ ...base, sellerName: "a".repeat(127) }));
    expect([...bytes.slice(0, 2)]).toEqual([0x01, 127]);
  });

  it("reads both forms back", () => {
    const name = "ش".repeat(80);
    const tags = decodeQrTlv(encodeQrTlv({ ...base, sellerName: name }));
    expect(tags.get(1)).toEqual(utf8(name));
    expect(tags.get(2)).toEqual(utf8(base.vatNumber));
  });
});
