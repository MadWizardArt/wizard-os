import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chromium } from "@playwright/test";

const origin = process.env.WARLOCK_PUBLIC_ORIGIN;
const operatorKey = process.env.WARLOCK_API_KEY;
assert.ok(origin, "WARLOCK_PUBLIC_ORIGIN must be set for the OAuth integration test");
assert.ok(operatorKey && operatorKey.length >= 32, "CI operator key must be set");

const { CHATGPT_CLIENT_ID, CHATGPT_REDIRECT_URI, WARLOCK_OAUTH_SCOPE, warlockMcpResource } =
  await import("../lib/warlock-mcp-oauth.ts");

const base = origin.replace(/\/+$/, "");
const resource = warlockMcpResource();
const verifier = "integration-verifier-0123456789-ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const challenge = createHash("sha256").update(verifier, "ascii").digest("base64url");
const state = "warlock-oauth-integration-state";
const redirect = "http://127.0.0.1:3000/api/warlock/oauth/authorize?" + new URLSearchParams({
  response_type: "code",
  client_id: CHATGPT_CLIENT_ID,
  redirect_uri: CHATGPT_REDIRECT_URI,
  resource,
  scope: WARLOCK_OAUTH_SCOPE + " offline_access",
  state,
  code_challenge: challenge,
  code_challenge_method: "S256",
});

let code;
let tokens;
  const consent = await fetch(redirect, { redirect: "manual" });
  assert.equal(consent.status, 200, "authorization endpoint should render consent");
  const html = await consent.text();
  assert.match(html, /Authorize Warlock Commerce/);
  assert.match(html, /name="code_challenge"/);

  // Use a real browser: fetch() does not enforce the consent page's CSP.
  // Intercept ChatGPT's callback so the CI code never leaves the test browser.
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext();
    await context.route(CHATGPT_REDIRECT_URI + "**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<p>OAuth callback received</p>" }));
    const page = await context.newPage();
    const violations = [];
    page.on("console", (message) => {
      if (message.text().includes("Content Security Policy")) violations.push(message.text());
    });
    await page.goto(redirect);
    await page.locator("#operator_key").fill(operatorKey);
    const [authorization] = await Promise.all([
      page.waitForResponse((response) =>
        response.request().method() === "POST"
        && new URL(response.url()).pathname === "/api/warlock/oauth/authorize"),
      page.getByRole("button", { name: "Authorize ChatGPT" }).click(),
    ]);
    assert.equal(authorization.status(), 303, "browser consent should issue a callback redirect");
    const location = authorization.headers().location;
    assert.ok(location, "authorization response should include a callback location");
    const callback = new URL(location);
    assert.equal(callback.origin + callback.pathname, CHATGPT_REDIRECT_URI);
    code = callback.searchParams.get("code");
    assert.ok(code, "browser should reach the callback with an authorization code");
    assert.equal(callback.searchParams.get("state"), state);
    assert.equal(callback.searchParams.get("iss"), base);
    assert.deepEqual(violations, [], "consent callback must not violate CSP");
  } finally {
    await browser.close();
  }

  const exchange = await fetch("http://127.0.0.1:3000/api/warlock/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: CHATGPT_CLIENT_ID,
      redirect_uri: CHATGPT_REDIRECT_URI,
      resource,
      code,
      code_verifier: verifier,
    }),
  });
  assert.equal(exchange.status, 200, "token endpoint should exchange the one-time code");
  tokens = await exchange.json();
  assert.equal(tokens.token_type, "Bearer");
  assert.equal(tokens.scope, WARLOCK_OAUTH_SCOPE + " offline_access");
  assert.ok(tokens.access_token);
  assert.ok(tokens.refresh_token);

  const mcpUrl = "http://127.0.0.1:3000/api/warlock/mcp";
  const callMcp = async (message, sessionId) => {
    const headers = {
      authorization: "Bearer " + tokens.access_token,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    };
    if (sessionId) headers["mcp-session-id"] = sessionId;
    return fetch(mcpUrl, { method: "POST", headers, body: JSON.stringify(message) });
  };
  const rpcPayload = async (response) => {
    const body = await response.text();
    if ((response.headers.get("content-type") || "").includes("text/event-stream")) {
      const data = body.split("\n").find((line) => line.startsWith("data: "));
      assert.ok(data, "MCP event stream should contain a JSON-RPC response");
      return JSON.parse(data.slice(6));
    }
    return JSON.parse(body);
  };

  const initialize = await callMcp({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "warlock-oauth-integration", version: "1.0.0" },
    },
  });
  assert.equal(initialize.status, 200, "OAuth access token should authorize MCP initialize");
  const sessionId = initialize.headers.get("mcp-session-id");
  const initializedResult = await rpcPayload(initialize);
  assert.equal(initializedResult.result?.serverInfo?.name, "warlock-commerce");

  const notification = await callMcp({
    jsonrpc: "2.0",
    method: "notifications/initialized",
  }, sessionId);
  assert.ok([200, 202].includes(notification.status));

  const listed = await callMcp({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
  }, sessionId);
  assert.equal(listed.status, 200, "initialized OAuth session should list tools");
  const listPayload = await rpcPayload(listed);
  const tools = listPayload.result?.tools;
  assert.equal(tools?.length, 52, "all Warlock tools should be returned");
  for (const name of ["inspect_financial_access", "get_etsy_sales", "get_etsy_payment_ledger", "get_printful_order_costs",
    "reconcile_commerce_orders", "audit_commerce_profit", "get_product_profitability", "get_financial_anomalies"]) {
    const tool = tools.find(tool => tool.name === name);
    assert.equal(tool?.annotations.readOnlyHint, true, name);
    assert.equal(tool.annotations.destructiveHint, false, name);
  }
  const financeAudit = await callMcp({ jsonrpc: "2.0", id: 71, method: "tools/call", params: {
    name: "audit_commerce_profit", arguments: { startDate: "2025-10-29", endDate: "2025-12-14" },
  } }, sessionId);
  const financeResult = (await rpcPayload(financeAudit)).result;
  assert.equal(financeResult.structuredContent.status, "PROVISIONAL");
  assert.equal(financeResult.structuredContent.shopPeriod.operatingContributionCents, null);
  assert.ok(financeResult.structuredContent.gaps.includes("etsy_receipts_incomplete"));
  assert.doesNotMatch(financeResult.content[0].text, /warlock_commerce_writes_disabled/);
  assert.ok(tools.some((tool) => tool.name === "intake_product"), "intake_product must be advertised in tools/list");
  assert.ok(tools.some((tool) => tool.name === "exclude_pre_draft_variants"), "exclude_pre_draft_variants must be advertised in tools/list");
  for (const name of ["inspect_etsy_shipping_profiles", "preview_etsy_shipping_change", "apply_etsy_shipping_change", "preview_etsy_listing_category", "apply_etsy_listing_category", "preview_etsy_listing_title", "apply_etsy_listing_title", "preview_etsy_draft_import", "apply_etsy_draft_import", "preview_etsy_listing_link", "apply_etsy_listing_link", "preview_garment_migration", "apply_garment_migration", "inspect_garment_migration", "enable_migrated_garment", "inspect_etsy_listing_images", "update_etsy_listing_image", "execute_etsy_draft_only", "get_product_bookkeeping", "record_product_note", "reconcile_etsy_listing", "inspect_etsy_variant_prices", "update_etsy_variant_prices", "update_product_prices", "reconcile_printful_product", "check_printful_import", "search_printful_catalog", "resolve_printful_catalog", "configure_printful_variant"]) assert.ok(tools.some(tool => tool.name === name), name);
  const intakeTool = tools.find(tool => tool.name === "intake_product");
  assert.deepEqual(intakeTool._meta["openai/fileParams"], ["files"]);
  const fileSchema = intakeTool.inputSchema.properties.files.items;
  assert.deepEqual([...fileSchema.required].sort(), ["download_url", "file_id"]);
  for (const name of ["download_url", "file_id", "mime_type", "file_name"]) {
    assert.equal(fileSchema.properties[name].type, "string");
  }
  const attachmentTool = tools.find(tool => tool.name === "attach_product_file");
  assert.ok(attachmentTool, "single-file attachment tool must be advertised");
  assert.deepEqual(attachmentTool._meta["openai/fileParams"], ["file"]);
  assert.ok(attachmentTool.inputSchema.required.includes("file"));
  assert.deepEqual([...attachmentTool.inputSchema.properties.file.required].sort(), ["download_url", "file_id"]);
  for (const name of ["download_url", "file_id", "mime_type", "file_name"]) {
    assert.equal(attachmentTool.inputSchema.properties.file.properties[name].type, "string");
  }
  for (const tool of tools) {
    assert.deepEqual(tool.securitySchemes, [{ type: "oauth2", scopes: [WARLOCK_OAUTH_SCOPE] }], tool.name);
    assert.deepEqual(tool._meta?.securitySchemes, tool.securitySchemes, tool.name);
  }

  const livePriceTool=tools.find(tool=>tool.name==="update_etsy_variant_prices");
  assert.equal(livePriceTool.annotations.readOnlyHint,false);
  assert.ok(livePriceTool.inputSchema.required.includes("confirmLivePriceWrite"));
  assert.ok(livePriceTool.inputSchema.required.includes("expectedInventoryFingerprint"));
  const inspectPriceTool=tools.find(tool=>tool.name==="inspect_etsy_variant_prices");
  assert.equal(inspectPriceTool.annotations.readOnlyHint,true);
  // CI does not enable commerce writes; the live capability must stop before credentials or APIs.
  const priceWrite=await callMcp({jsonrpc:"2.0",id:3,method:"tools/call",params:{name:"update_etsy_variant_prices",arguments:{
    productId:"ci-disabled",expectedInventoryFingerprint:"a".repeat(64),confirmLivePriceWrite:true,
    prices:[{variantId:"ci-variant",expectedEtsyPriceCents:5700,expectedPrintfulRetailPriceCents:5700,retailPriceCents:5744}],
  }}},sessionId);
  const priceResult=(await rpcPayload(priceWrite)).result;
  assert.equal(priceResult.isError,true);
  assert.match(priceResult.content[0].text,/warlock_commerce_writes_disabled/);

  // Exercise the authenticated HTTP route, not only the schema helper. Invalid
  // coordinates must return actionable fields without loading products or suppliers.
  const invalidPlacement=await callMcp({jsonrpc:"2.0",id:31,method:"tools/call",params:{name:"preview_printful_placements",arguments:{
    productId:"ci-missing-placement-product",variants:[{variantId:"ci-variant",files:[{assetId:"ci-master",type:"right sleeve",position:{area_width:900,area_height:3600,width:"3 inches",height:3600,top:0,left:0}}]}],
  }}},sessionId);
  assert.equal(invalidPlacement.status,200);
  const invalidPlacementResult=(await rpcPayload(invalidPlacement)).result;
  assert.equal(invalidPlacementResult.isError,true);
  assert.equal(invalidPlacementResult.structuredContent.error,"printful_placement_arguments_invalid");
  assert.deepEqual(invalidPlacementResult.structuredContent.fields.map(field=>field.field),["variants.0.files.0.type","variants.0.files.0.position.width"]);
  const validPlacement=await callMcp({jsonrpc:"2.0",id:32,method:"tools/call",params:{name:"preview_printful_placements",arguments:{
    productId:"ci-missing-placement-product",variants:[{variantId:"ci-variant",files:[{assetId:"ci-master",type:"sleeve_right",position:{area_width:900,area_height:3600,width:900,height:3600,top:0,left:0}}]}],
  }}},sessionId);
  const validPlacementResult=(await rpcPayload(validPlacement)).result;
  assert.equal(validPlacementResult.isError,true);
  assert.match(validPlacementResult.content[0].text,/printful_placement_product_missing/);

  const replay = await fetch("http://127.0.0.1:3000/api/warlock/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: CHATGPT_CLIENT_ID,
      redirect_uri: CHATGPT_REDIRECT_URI,
      resource,
      code,
      code_verifier: verifier,
    }),
  });
  assert.equal(replay.status, 400, "authorization codes must be single-use");
  console.log("Warlock OAuth consent, code exchange, authenticated MCP initialize, and all fifty-two tools/list descriptors passed.");

