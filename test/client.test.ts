import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Beliq, BeliqApiError } from '../src/index';
import type { Invoice } from '../src/index';

const fixture = (name: string): string =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

const decode = (b: unknown): string => new TextDecoder().decode(b as Uint8Array);
const apiKey = 'blq_test_key';

interface Captured {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

interface MockResponse {
  status?: number;
  headers?: Record<string, string>;
  body: string | Uint8Array;
}

interface FetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
}

/** A fake fetch that records every request and replies from the responder. */
function mock(responder: (call: Captured) => MockResponse) {
  const calls: Captured[] = [];
  const impl = async (input: string | URL, init?: FetchInit): Promise<Response> => {
    const call: Captured = {
      url: String(input),
      method: init?.method ?? 'GET',
      headers: init?.headers ?? {},
      body: init?.body,
    };
    calls.push(call);
    const r = responder(call);
    return new Response(r.body, { status: r.status ?? 200, headers: r.headers });
  };
  return { fetchImpl: impl as unknown as typeof fetch, calls };
}

function minimalInvoice(): Invoice {
  return {
    number: 'IT-2026-001',
    issueDate: '2026-01-15',
    currencyCode: 'EUR',
    seller: { name: 'Seller GmbH', address: { city: 'Berlin', postalCode: '10115', countryCode: 'DE' } },
    buyer: { name: 'Buyer GmbH', address: { city: 'Munich', postalCode: '80331', countryCode: 'DE' } },
    lines: [
      { description: 'Consulting', quantity: 10, unitCode: 'HUR', unitPrice: 100, lineTotal: 1000, vatRate: 19, vatCategoryCode: 'S' },
    ],
    totalNetAmount: 1000,
    totalTaxAmount: 190,
    totalGrossAmount: 1190,
  };
}

describe('Beliq client', () => {
  it('requires an apiKey', () => {
    expect(() => new Beliq({ apiKey: '' })).toThrow(/apiKey is required/);
  });

  it('me() GETs /v1/me with the X-API-Key header and parses the envelope', async () => {
    const { fetchImpl, calls } = mock(() => ({ body: fixture('me.json') }));
    const acct = await new Beliq({ apiKey, fetch: fetchImpl }).me();
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.beliq.eu/v1/me');
    expect(calls[0].method).toBe('GET');
    expect(calls[0].headers['X-API-Key']).toBe(apiKey);
    expect(calls[0].headers['Authorization']).toBeUndefined();
    expect(acct.org.name).toBe('Acme GmbH');
    expect(acct.quota.remaining).toBe(9863);
    // Which allowance `quota` describes. A caller that only sees a parsed body
    // has no other way to tell: the x-beliq-livemode header is not in it, and
    // keyPrefix is null on the dashboard-assertion path.
    expect(acct.livemode).toBe(true);
    expect(acct.quota.resetsAt).toBe('2026-09-14T09:00:00.000Z');
    expect(acct.deliveries?.remaining).toBe(988);
  });

  it('strips a trailing slash from a custom baseUrl', async () => {
    const { fetchImpl, calls } = mock(() => ({ body: fixture('me.json') }));
    await new Beliq({ apiKey, baseUrl: 'https://staging.beliq.eu/', fetch: fetchImpl }).me();
    expect(calls[0].url).toBe('https://staging.beliq.eu/v1/me');
  });

  it('strips every trailing slash, and a long run of slashes costs linear time', async () => {
    const { fetchImpl, calls } = mock(() => ({ body: fixture('me.json') }));
    await new Beliq({ apiKey, baseUrl: 'https://staging.beliq.eu///', fetch: fetchImpl }).me();
    expect(calls[0].url).toBe('https://staging.beliq.eu/v1/me');

    // The regex this replaced took about 3 s on this input; the loop takes about 1 ms.
    const slow = `https://staging.beliq.eu${'/'.repeat(100_000)}x`;
    const started = performance.now();
    new Beliq({ apiKey, baseUrl: slow, fetch: fetchImpl });
    expect(performance.now() - started).toBeLessThan(500);
  });

  it('validate() posts raw XML with the right query and parses the result', async () => {
    const { fetchImpl, calls } = mock(() => ({ body: fixture('validate-invalid.json') }));
    const xml = '<rsm:CrossIndustryInvoice/>';
    const result = await new Beliq({ apiKey, fetch: fetchImpl }).validate(xml, { format: 'cii' });
    const call = calls[0];
    expect(call.url).toBe('https://api.beliq.eu/v1/validate?format=cii');
    expect(call.method).toBe('POST');
    expect(call.headers['Content-Type']).toBe('application/xml');
    expect(decode(call.body)).toBe(xml);
    expect(result.valid).toBe(false);
    expect(result.errors[0].ruleId).toBe('BR-DE-15');
    expect(result.errors[0].severity).toBe('error');
    expect(result.schematronVersion).toBe('1.3.16');
  });

  it('honors auth:bearer and serializes boolean query params', async () => {
    const { fetchImpl, calls } = mock(() => ({ body: fixture('validate-invalid.json') }));
    await new Beliq({ apiKey, auth: 'bearer', fetch: fetchImpl }).validate('<x/>', {
      format: 'auto',
      franceCtc: true,
    });
    const call = calls[0];
    expect(call.headers['Authorization']).toBe(`Bearer ${apiKey}`);
    expect(call.headers['X-API-Key']).toBeUndefined();
    expect(call.url).toBe('https://api.beliq.eu/v1/validate?format=auto&franceCtc=true');
  });

  it('sniffs application/pdf from the document bytes', async () => {
    const { fetchImpl, calls } = mock(() => ({ body: fixture('validate-invalid.json') }));
    await new Beliq({ apiKey, fetch: fetchImpl }).validate(new TextEncoder().encode('%PDF-1.7'));
    expect(calls[0].headers['Content-Type']).toBe('application/pdf');
    expect(calls[0].url).toBe('https://api.beliq.eu/v1/validate');
  });

  it('parse() posts to /v1/parse and returns the structured invoice', async () => {
    const { fetchImpl, calls } = mock(() => ({ body: fixture('parse.json') }));
    const result = await new Beliq({ apiKey, fetch: fetchImpl }).parse('<x/>', { format: 'auto' });
    expect(calls[0].url).toBe('https://api.beliq.eu/v1/parse?format=auto');
    expect(result.format).toBe('cii');
    expect(result.invoice.number).toBe('IT-2026-001');
    expect(result.profileUrn).toBe('urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0');
    expect(result.businessProcessId).toBe('urn:fdc:peppol.eu:2017:poacc:billing:01:1.0');
    // Absent on a document that is not French, rather than false.
    expect(result.franceCtcDetected).toBeUndefined();
    // The parsed invoice is a subset of the document: these say what is left.
    expect(result.warnings[0].code).toBe('PARSE_NOT_RETURNED');
    expect(result.warnings[0].elements?.[0]).toEqual({
      path: '/rsm:CrossIndustryInvoice/rsm:ExchangedDocument/ram:IncludedNote',
      count: 2,
    });
  });

  it('parse() returns a field only when the answer holds it, and puts nothing in its place', async () => {
    // What api.beliq.eu answered on 2026-10-08 for a UBL invoice that states no
    // street or city for the seller, no unit code or VAT category on its line,
    // and a total with VAT whose text, `1.190,00`, is not an xs:decimal.
    const { fetchImpl } = mock(() => ({ body: fixture('parse-fields-left-out.json') }));
    const { invoice, warnings } = await new Beliq({ apiKey, fetch: fetchImpl }).parse('<x/>');
    expect(invoice.lines).toEqual([
      { description: 'Control item', quantity: 2, unitPrice: 50, lineTotal: 100, vatRate: 19 },
    ]);
    expect(invoice.seller?.address).toEqual({ postalCode: '10115', countryCode: 'DE' });
    expect(invoice.totalNetAmount).toBe(100);
    expect(invoice).not.toHaveProperty('totalGrossAmount');
    // The refused text draws a warning that names the field and the element.
    expect(warnings).toHaveLength(1);
    expect(warnings[0].code).toBe('PARSE_VALUE_NOT_FOUND');
    expect(warnings[0].field).toBe('totalGrossAmount');
    expect(warnings[0].elements).toEqual([
      { path: '/Invoice/cac:LegalMonetaryTotal/cbc:TaxInclusiveAmount', count: 1 },
    ]);
  });

  it('generate() posts JSON and returns decoded XML plus header metadata', async () => {
    const xmlDoc = '<?xml version="1.0"?><rsm:CrossIndustryInvoice/>';
    const { fetchImpl, calls } = mock(() => ({
      body: xmlDoc,
      headers: { 'content-type': 'application/xml', 'x-schematron-version': '1.3.16', 'x-output-envelope': 'cii' },
    }));
    const result = await new Beliq({ apiKey, fetch: fetchImpl }).generate({
      standard: 'xrechnung',
      verify: true,
      invoice: minimalInvoice(),
    });
    const call = calls[0];
    expect(call.url).toBe('https://api.beliq.eu/v1/generate');
    expect(call.method).toBe('POST');
    expect(call.headers['Content-Type']).toBe('application/json');
    const sent = JSON.parse(call.body as string);
    expect(sent).toMatchObject({ standard: 'xrechnung', output: 'xml', verify: true });
    expect(sent.invoice.number).toBe('IT-2026-001');
    expect(result.contentType).toContain('application/xml');
    expect(result.xml).toBe(xmlDoc);
    expect(result.meta.schematronVersion).toBe('1.3.16');
    expect(result.meta.outputEnvelope).toBe('cii');
  });

  it('generate() returns raw bytes (no xml) for a PDF output', async () => {
    const pdfBytes = new TextEncoder().encode('%PDF-1.7\nbinary');
    const { fetchImpl } = mock(() => ({
      body: pdfBytes,
      headers: { 'content-type': 'application/pdf', 'x-pdf-kind': 'PDF/A-3B' },
    }));
    const result = await new Beliq({ apiKey, fetch: fetchImpl }).generate({
      standard: 'zugferd',
      output: 'pdf',
      facturxProfile: 'en16931',
      invoice: minimalInvoice(),
    });
    expect(result.xml).toBeUndefined();
    expect(decode(result.bytes).startsWith('%PDF-')).toBe(true);
    expect(result.meta.pdfKind).toBe('PDF/A-3B');
  });

  it('convert() posts raw bytes and maps conversion metadata headers', async () => {
    const ublDoc = '<Invoice xmlns="urn:oasis:names:specification:ubl"/>';
    const cac = '{urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2}';
    const lostElements = ['AccountingSupplierParty', 'AccountingCustomerParty'].map((party) => ({
      path: `/Invoice/${cac}${party}/${cac}Party/cbc:EndpointID`,
      value: null,
      reason: 'Peppol endpoint stripped (target is not peppol-bis)',
      severity: 'info',
      acceptableLoss: true,
    }));
    const { fetchImpl, calls } = mock(() => ({
      body: ublDoc,
      headers: {
        'content-type': 'application/xml',
        'x-source-format': 'peppol-bis',
        'x-target-format': 'ubl',
        'x-profile-detected': 'peppol-bis',
        'x-lost-elements-count': '2',
        'x-lost-elements': JSON.stringify(lostElements),
        'x-conversion-tools': 'beliq-engine@1.0',
        'x-beliq-livemode': 'false',
      },
    }));
    const result = await new Beliq({ apiKey, fetch: fetchImpl }).convert('<rsm:CrossIndustryInvoice/>', {
      targetFormat: 'ubl',
      sourceFormat: 'auto',
    });
    expect(calls[0].url).toBe('https://api.beliq.eu/v1/convert?sourceFormat=auto&targetFormat=ubl');
    expect(calls[0].headers['Content-Type']).toBe('application/xml');
    expect(result.meta.targetFormat).toBe('ubl');
    expect(result.meta.lostElementsCount).toBe(2);
    expect(result.meta.lostElements).toEqual(lostElements);
    expect(result.meta.conversionTools).toBe('beliq-engine@1.0');
    expect(result.meta.livemode).toBe(false);
    expect(decode(result.bytes)).toBe(ublDoc);
  });

  it('convert() keeps the truncation entry the API sends in place of a list past its header cap', async () => {
    const truncated = { truncated: true, reason: '412 entries passed the header cap' };
    const { fetchImpl } = mock(() => ({
      body: '<Invoice/>',
      headers: {
        'content-type': 'application/xml',
        'x-lost-elements-count': '412',
        'x-lost-elements': JSON.stringify([truncated]),
      },
    }));
    const result = await new Beliq({ apiKey, fetch: fetchImpl }).convert('<rsm:CrossIndustryInvoice/>', {
      targetFormat: 'ubl',
    });
    expect(result.meta.lostElementsCount).toBe(412);
    expect(result.meta.lostElements).toEqual([truncated]);
  });

  it('convert() leaves conversionTools undefined when the API sends no x-conversion-tools', async () => {
    const { fetchImpl } = mock(() => ({
      body: '<Invoice/>',
      headers: { 'content-type': 'application/xml', 'x-source-format': 'cii', 'x-target-format': 'ubl' },
    }));
    const result = await new Beliq({ apiKey, fetch: fetchImpl }).convert('<rsm:CrossIndustryInvoice/>', {
      targetFormat: 'ubl',
    });
    expect(result.meta.conversionTools).toBeUndefined();
  });

  it('derives livemode from the key prefix without a request', () => {
    expect(new Beliq({ apiKey: 'blq_test_abc' }).livemode).toBe(false);
    expect(new Beliq({ apiKey: 'blq_live_abc' }).livemode).toBe(true);
    // A legacy prefix-less key is treated as live, matching the server.
    expect(new Beliq({ apiKey: 'blq_legacykey' }).livemode).toBe(true);
  });

  it('refuses an admin key at construction', () => {
    expect(() => new Beliq({ apiKey: 'blq_admin_abc' })).toThrow(
      /admin API key \(blq_admin_\).*Management routes only.*data API key \(blq_live_ or blq_test_\)/,
    );
    // The kind is the prefix up to its underscore: a data key whose secret merely
    // contains the letters is not refused.
    expect(new Beliq({ apiKey: 'blq_live_admin_abc' }).livemode).toBe(true);
  });

  it('generate({ seal: true }) requests JSON mode and returns the sha256 + validationResult', async () => {
    const xmlDoc = '<?xml version="1.0"?><rsm:CrossIndustryInvoice/>';
    const bytes = new TextEncoder().encode(xmlDoc);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const envelope = JSON.stringify({
      success: true,
      data: {
        invoiceId: '',
        format: 'cii',
        standard: 'xrechnung',
        profile: 'xrechnung',
        validationResult: { valid: true, format: 'cii', errors: [], warnings: [], schematronVersion: '1.3.16' },
        output: Buffer.from(bytes).toString('base64'),
        outputFormat: 'xml',
        contentType: 'application/xml',
        sha256,
      },
    });
    const { fetchImpl, calls } = mock(() => ({
      body: envelope,
      headers: { 'content-type': 'application/json', 'x-beliq-livemode': 'false', 'x-ruleset-sha256': 'abc123' },
    }));
    const result = await new Beliq({ apiKey, fetch: fetchImpl }).generate({
      standard: 'xrechnung',
      invoice: minimalInvoice(),
      seal: true,
    });
    expect(calls[0].headers['Accept']).toBe('application/json');
    expect(result.contentType).toContain('application/xml');
    expect(result.xml).toBe(xmlDoc);
    expect(result.sha256).toBe(sha256);
    // The seal is self-verifying: hashing the returned bytes reproduces the returned hash.
    expect(createHash('sha256').update(result.bytes).digest('hex')).toBe(sha256);
    expect(result.validationResult?.valid).toBe(true);
    expect(result.meta.livemode).toBe(false);
    expect(result.meta.rulesetSha256).toBe('abc123');
  });

  it('surfaces livemode and the ruleset seal headers on a binary generate', async () => {
    const { fetchImpl } = mock(() => ({
      body: new TextEncoder().encode('%PDF-1.7'),
      headers: {
        'content-type': 'application/pdf',
        'x-beliq-livemode': 'true',
        'x-ruleset-sha256': 'deadbeef',
        'x-ruleset-artifacts': '[{"key":"en16931_cii_schematron","version":"1.3.16","fileSha256":"aa"}]',
      },
    }));
    const result = await new Beliq({ apiKey: 'blq_live_x', fetch: fetchImpl }).generate({
      standard: 'zugferd',
      output: 'pdf',
      invoice: minimalInvoice(),
    });
    expect(result.sha256).toBeUndefined();
    expect(result.meta.livemode).toBe(true);
    expect(result.meta.rulesetSha256).toBe('deadbeef');
    expect(result.meta.rulesetArtifacts?.[0].key).toBe('en16931_cii_schematron');
  });

  it('throws BeliqApiError with the typed code on a 4xx (JSON endpoint)', async () => {
    const { fetchImpl } = mock(() => ({ status: 400, body: fixture('error-validation-error.json') }));
    const err = await new Beliq({ apiKey, fetch: fetchImpl })
      .validate('<x/>', { franceCtc: true })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BeliqApiError);
    const apiErr = err as BeliqApiError;
    expect(apiErr.code).toBe('VALIDATION_ERROR');
    expect(apiErr.status).toBe(400);
    expect(apiErr.message).toContain('must be boolean');
    expect(apiErr.details?.fields).toHaveLength(1);
  });

  it('parses the error envelope even when a binary endpoint fails', async () => {
    const { fetchImpl } = mock(() => ({
      status: 422,
      body: fixture('error-conversion-unsupported-pair.json'),
    }));
    const err = await new Beliq({ apiKey, fetch: fetchImpl })
      .convert('<x/>', { targetFormat: 'ubl' })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BeliqApiError);
    expect((err as BeliqApiError).code).toBe('CONVERSION_UNSUPPORTED_PAIR');
    expect((err as BeliqApiError).status).toBe(422);
  });
});
