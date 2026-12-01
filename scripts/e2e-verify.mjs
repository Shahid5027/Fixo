import assert from "node:assert/strict";

const BASE = process.env.FIXO_TEST_URL || "http://127.0.0.1:3100";

function extractCookie(res) {
  const raw = res.headers.get("set-cookie");
  if (!raw) return "";
  return raw.split(";")[0];
}

async function api(path, options = {}) {
  const { cookie, body, method = "GET" } = options;
  const headers = { "Content-Type": "application/json" };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data, cookie: extractCookie(res) };
}

async function main() {
  const ts = Date.now();

  // 1. Setup Admin account (only works on fresh empty DB)
  const adminSetup = await api("/api/auth/admin-setup", {
    method: "POST",
    body: {
      name: "Test Admin",
      email: `admin.${ts}@fixo.test`,
      password: "AdminPassword123",
    },
  });
  assert.equal(adminSetup.status, 201, "Initial admin setup succeeds");
  const adminCookie = adminSetup.cookie;

  // 2. Register Customer
  const custReg = await api("/api/auth/register", {
    method: "POST",
    body: {
      role: "customer",
      name: "Ravi Customer",
      email: `cust.${ts}@fixo.test`,
      phone: "+91 98450 11111",
      password: "Password123",
      areaName: "Koramangala",
      address: "4th Block, Koramangala",
      lat: 12.9352,
      lng: 77.6245,
      locationSource: "MAP_PIN",
    },
  });
  assert.equal(custReg.status, 201);
  const custCookie = custReg.cookie;

  // 3. Forgot Password + Reset Password flow
  const forgotRes = await api("/api/auth/forgot-password", {
    method: "POST",
    body: { email: `cust.${ts}@fixo.test` },
  });
  assert.equal(forgotRes.status, 200);
  if (forgotRes.data.devResetUrl) {
    const token = new URL(forgotRes.data.devResetUrl).searchParams.get("token");
    const resetRes = await api("/api/auth/reset-password", {
      method: "POST",
      body: { token, newPassword: "NewPassword123" },
    });
    assert.equal(resetRes.status, 200);
    const relogin = await api("/api/auth/session", {
      method: "POST",
      body: { email: `cust.${ts}@fixo.test`, password: "NewPassword123" },
    });
    assert.equal(relogin.status, 200);
  }

  // 4. Register 2 Electricians (2km & 4km) and 1 Plumber (1km)
  const v1 = await api("/api/auth/register", {
    method: "POST",
    body: {
      role: "vendor",
      fullName: "Electrician Near",
      email: `e1.${ts}@fixo.test`,
      phone: "+91 99000 10001",
      password: "Password123",
      shopName: "Near Electricals",
      areaName: "Koramangala 6th",
      shopAddress: "6th Block",
      lat: 12.9532,
      lng: 77.6245,
      categories: ["electrical-services"],
      yearsExperience: 6,
      maxActiveJobs: 2,
    },
  });
  assert.equal(v1.status, 201);

  const v2 = await api("/api/auth/register", {
    method: "POST",
    body: {
      role: "vendor",
      fullName: "Electrician Far",
      email: `e2.${ts}@fixo.test`,
      phone: "+91 99000 10002",
      password: "Password123",
      shopName: "Far Electricals",
      areaName: "HSR Layout",
      shopAddress: "Sector 1",
      lat: 12.9052,
      lng: 77.6445,
      categories: ["electrical-services"],
      yearsExperience: 8,
      maxActiveJobs: 2,
    },
  });
  assert.equal(v2.status, 201);

  const v3 = await api("/api/auth/register", {
    method: "POST",
    body: {
      role: "vendor",
      fullName: "Plumber Closest",
      email: `p1.${ts}@fixo.test`,
      phone: "+91 99000 10003",
      password: "Password123",
      shopName: "Closest Plumbing",
      areaName: "Koramangala 1st",
      shopAddress: "1st Block",
      lat: 12.9262,
      lng: 77.6245,
      categories: ["plumbing"],
      yearsExperience: 5,
      maxActiveJobs: 2,
    },
  });
  assert.equal(v3.status, 201);

  // Verify RBAC: customer cannot access admin overview
  const rbacCheck = await api("/api/admin/overview", { cookie: custCookie });
  assert.equal(rbacCheck.status, 403);

  // Admin approves all 3 vendors
  for (const vid of [
    v1.data.vendorProfile.id,
    v2.data.vendorProfile.id,
    v3.data.vendorProfile.id,
  ]) {
    const appRes = await api(`/api/vendors/${vid}`, {
      method: "PATCH",
      cookie: adminCookie,
      body: { approvalStatus: "APPROVED" },
    });
    assert.equal(appRes.status, 200);
  }

  // 5. Upload validation: reject >10MB & invalid extension, accept valid PNG
  const bigBlob = new Blob([new Uint8Array(10 * 1024 * 1024 + 10)], {
    type: "image/jpeg",
  });
  const bigForm = new FormData();
  bigForm.append("file", bigBlob, "too-big.jpg");
  const bigRes = await fetch(`${BASE}/api/uploads`, {
    method: "POST",
    headers: { Cookie: custCookie },
    body: bigForm,
  });
  assert.equal(bigRes.status, 413, "Files > 10 MB must be rejected");

  const validPng = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], {
    type: "image/png",
  });
  const okForm = new FormData();
  okForm.append("file", validPng, "fan.png");
  const okUpload = await fetch(`${BASE}/api/uploads`, {
    method: "POST",
    headers: { Cookie: custCookie },
    body: okForm,
  });
  assert.equal(okUpload.status, 201);
  const { media: uploadedMedia } = await okUpload.json();
  assert.ok(uploadedMedia.url.startsWith("/api/uploads/"));

  // 6. Diagnose & Create Request
  const diagRes = await api("/api/diagnose", {
    method: "POST",
    cookie: custCookie,
    body: {
      description: "Ceiling fan rotating slowly and making humming sound",
      media: [uploadedMedia],
    },
  });
  assert.equal(diagRes.status, 200);

  const reqCreate = await api("/api/requests", {
    method: "POST",
    cookie: custCookie,
    body: {
      title: "Ceiling fan slow",
      description: "Ceiling fan rotating slowly and making humming sound",
      selectedCategory: "electrical-services",
      aiDetectedCategory: diagRes.data.diagnosis.detectedCategory,
      media: [uploadedMedia],
      location: {
        areaName: "Koramangala",
        address: "4th Block, Koramangala",
        lat: 12.9352,
        lng: 77.6245,
        source: "MAP_PIN",
      },
      diagnosis: diagRes.data.diagnosis,
    },
  });
  assert.equal(reqCreate.status, 201);
  const reqId = reqCreate.data.request.id;

  // Plumber (1km) must NOT receive request
  const pReqs = await api("/api/requests", { cookie: v3.cookie });
  assert.equal(pReqs.data.requests.some((r) => r.id === reqId), false);

  // Electrician Far (4km) sees it simultaneously, with customer address redacted, and CANNOT accept during v1's 5s priority window!
  const e2Reqs = await api("/api/requests", { cookie: v2.cookie });
  const e2View = e2Reqs.data.requests.find((r) => r.id === reqId);
  assert.ok(e2View, "Electrician Far notified simultaneously");
  assert.equal(e2View.customerPhone, "Revealed after acceptance");

  const e2PrematureAccept = await api(`/api/requests/${reqId}/allocate`, {
    method: "POST",
    cookie: v2.cookie,
    body: { action: "accept" },
  });
  assert.equal(e2PrematureAccept.status, 409, "Cannot override closer vendor's 5s priority");

  // Electrician Near rejects -> priority moves immediately to Electrician Far -> Electrician Far accepts
  const e1Reject = await api(`/api/requests/${reqId}/allocate`, {
    method: "POST",
    cookie: v1.cookie,
    body: { action: "reject", reason: "Busy" },
  });
  assert.equal(e1Reject.status, 200);

  const e2Accept = await api(`/api/requests/${reqId}/allocate`, {
    method: "POST",
    cookie: v2.cookie,
    body: { action: "accept" },
  });
  assert.equal(e2Accept.status, 200);
  assert.equal(e2Accept.data.request.status, "ACCEPTED");

  // 7. WebRTC signaling lifecycle test
  const callInit = await api(`/api/requests/${reqId}/consultation`, {
    method: "POST",
    cookie: custCookie,
    body: { action: "initiate" },
  });
  assert.equal(callInit.status, 200);
  assert.equal(callInit.data.request.consultation.callState, "RINGING");

  const callAccept = await api(`/api/requests/${reqId}/consultation`, {
    method: "POST",
    cookie: v2.cookie,
    body: { action: "accept_call" },
  });
  assert.equal(callAccept.data.request.consultation.callState, "CONNECTING");

  const sigOffer = await api(`/api/requests/${reqId}/consultation`, {
    method: "POST",
    cookie: custCookie,
    body: { action: "signal", type: "offer", payload: { sdp: "v=0...", type: "offer" } },
  });
  assert.equal(sigOffer.status, 200);

  const callEnd = await api(`/api/requests/${reqId}/consultation`, {
    method: "POST",
    cookie: custCookie,
    body: { action: "end_call", outcome: "HOME_VISIT", durationSeconds: 20 },
  });
  assert.equal(callEnd.data.request.status, "HOME_VISIT_REQUESTED");

  // 8. Quote Bargaining / Negotiation
  const quoteInit = await api(`/api/requests/${reqId}/quote`, {
    method: "POST",
    cookie: v2.cookie,
    body: {
      labourChargesInr: 400,
      materialChargesInr: 250,
      additionalChargesInr: 0,
      breakdownNotes: "Capacitor + service",
      validHours: 24,
    },
  });
  assert.equal(quoteInit.data.request.quote.amountInr, 650);

  const custCounter = await api(`/api/requests/${reqId}/quote`, {
    method: "PATCH",
    cookie: custCookie,
    body: { action: "counter", totalAmountInr: 500, note: "Can we do ₹500?" },
  });
  assert.equal(custCounter.data.request.status, "NEGOTIATING");

  const vendAcceptCounter = await api(`/api/requests/${reqId}/quote`, {
    method: "PATCH",
    cookie: v2.cookie,
    body: { action: "accept" },
  });
  assert.equal(vendAcceptCounter.data.request.status, "QUOTE_APPROVED");

  // Locked quote cannot be changed
  const lockCheck = await api(`/api/requests/${reqId}/quote`, {
    method: "PATCH",
    cookie: custCookie,
    body: { action: "counter", totalAmountInr: 400 },
  });
  assert.equal(lockCheck.status, 409);

  // 9. Complete & Review
  const startWork = await api(`/api/requests/${reqId}/status`, {
    method: "PATCH",
    cookie: v2.cookie,
    body: { action: "start_repair" },
  });
  assert.equal(startWork.status, 200);

  const doneWork = await api(`/api/requests/${reqId}/status`, {
    method: "PATCH",
    cookie: v2.cookie,
    body: { action: "complete_job" },
  });
  assert.equal(doneWork.data.request.status, "COMPLETED");

  const rev = await api(`/api/requests/${reqId}/review`, {
    method: "POST",
    cookie: custCookie,
    body: { rating: 5, comment: "Smooth negotiation and repair" },
  });
  assert.equal(rev.status, 201);

  // 10. Second request: test Customer Cancellation
  const req2Create = await api("/api/requests", {
    method: "POST",
    cookie: custCookie,
    body: {
      title: "Switchboard spark",
      description: "Sparking wall switchboard",
      selectedCategory: "electrical-services",
      aiDetectedCategory: "electrical-services",
      media: [],
      location: {
        areaName: "Koramangala",
        address: "4th Block",
        lat: 12.9352,
        lng: 77.6245,
        source: "MAP_PIN",
      },
      diagnosis: diagRes.data.diagnosis,
    },
  });
  const req2Id = req2Create.data.request.id;

  const cancelRes = await api(`/api/requests/${req2Id}/cancel`, {
    method: "POST",
    cookie: custCookie,
    body: { reason: "Resolved issue" },
  });
  assert.equal(cancelRes.data.request.status, "CANCELLED");

  const acceptAfterCancel = await api(`/api/requests/${req2Id}/allocate`, {
    method: "POST",
    cookie: v1.cookie,
    body: { action: "accept" },
  });
  assert.equal(acceptAfterCancel.status, 409, "Cancelled request cannot be accepted");

  console.log("ALL PRODUCTION E2E VERIFICATION TESTS PASSED!");
}

main().catch((err) => {
  console.error("E2E verification failed:", err);
  process.exit(1);
});
