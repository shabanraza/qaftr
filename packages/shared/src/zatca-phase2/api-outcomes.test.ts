import { describe, expect, it } from "bun:test";
import { ZatcaApiError, createZatcaClient } from "./api-client";

const creds = { binarySecurityToken: "t", secret: "s" };
const doc = { invoiceHash: "h", uuid: "u", signedXml: "<Invoice/>" };
const client = (status: number, body: unknown) =>
  createZatcaClient({
    environment: "sandbox",
    fetch: (async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status })) as unknown as typeof fetch,
  });
const error = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as ZatcaApiError;
  }
  throw new Error("expected a rejection");
};

describe("documents ZATCA already has", () => {
  it("treats 409 on reporting as accepted, although the body says NOT_REPORTED", async () => {
    const r = await client(409, {
      validationResults: {
        errorMessages: [{ type: "ERROR", code: null, category: null, message: "Invoice was already Reported successfully earlier.", status: "ERROR" }],
        status: "ERROR",
      },
      reportingStatus: "NOT_REPORTED",
    }).reportInvoice(creds, doc);
    expect(r).toMatchObject({ ok: true, alreadySubmitted: true, httpStatus: 409, errors: [] });
  });

  it("treats 208 on clearance as cleared and keeps the stamped copy", async () => {
    const r = await client(208, {
      validationResults: { warningMessages: [], errorMessages: [], status: "PASS" },
      clearanceStatus: "CLEARED",
      clearedInvoice: btoa("<Invoice>stamped</Invoice>"),
    }).clearInvoice(creds, doc);
    expect(r).toMatchObject({ ok: true, alreadySubmitted: true, clearedInvoiceXml: "<Invoice>stamped</Invoice>" });
  });
});

describe("only a validation result can reject a document", () => {
  it("is rejected when ZATCA lists errors", async () => {
    const r = await client(400, {
      validationResults: { errorMessages: [{ type: "ERROR", code: "BR-KSA-44", category: "KSA", message: "m", status: "ERROR" }], status: "ERROR" },
      clearanceStatus: "NOT_CLEARED",
    }).clearInvoice(creds, doc);
    expect(r).toMatchObject({ ok: false, rejected: true });
  });

  // Seen live: a gateway-level 400 with no validation result.
  it("is not a rejection when a 400 has no validation result", async () => {
    const e = await error(client(400, { timestamp: "x", status: 400, error: "Bad Request", path: "/invoices/reporting/single" }).reportInvoice(creds, doc));
    expect(e).toBeInstanceOf(ZatcaApiError);
    expect(e.httpStatus).toBe(400);
  });

  it("marks 401 as a credential problem", async () => {
    const e = await error(client(401, "").reportInvoice(creds, doc));
    expect(e).toMatchObject({ httpStatus: 401, credentialRejected: true });
  });

  it("does not call a 200 accepted when the status says otherwise", async () => {
    const r = await client(200, { validationResults: { errorMessages: [], status: "PASS" }, clearanceStatus: "NOT_CLEARED" }).clearInvoice(creds, doc);
    expect(r.ok).toBe(false);
  });
});

describe("timeouts", () => {
  it("gives up after the limit and says the request can be repeated", async () => {
    const c = createZatcaClient({
      environment: "sandbox",
      timeoutMs: 20,
      fetch: ((_u: string, init: RequestInit) =>
        new Promise((_r, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted"))))) as unknown as typeof fetch,
    });
    expect(await error(c.reportInvoice(creds, doc))).toMatchObject({ httpStatus: 0, retryable: true });
  });
});

describe("renewal", () => {
  it("returns the compliance certificate when ZATCA first wants compliance checks (428)", async () => {
    const r = await client(428, { requestID: 1234567890123, dispositionMessage: "NOT_COMPLIANT", binarySecurityToken: "b", secret: "s2" }).renewProductionCsid(creds, {
      csrBase64: "c",
      otp: "123456",
    });
    expect(r).toMatchObject({ requestId: "1234567890123", complianceRequired: true });
  });

  it("reads the documented example, which nests the certificate under value", async () => {
    const r = await client(428, { value: { requestID: 5, dispositionMessage: "NOT_COMPLIANT", binarySecurityToken: "b", secret: "s2" } }).renewProductionCsid(creds, {
      csrBase64: "c",
      otp: "123456",
    });
    expect(r).toMatchObject({ requestId: "5", secret: "s2", complianceRequired: true });
  });
});
