# FIXO — Local Service Marketplace

**Tagline:** *"Your Problem. Our People. Fixed."*

Fixo is a full-stack local service marketplace built with Next.js App Router, TypeScript, Tailwind CSS, Leaflet + OpenStreetMap, WebRTC peer-to-peer consultation, and AI-assisted problem diagnosis.

---

## Core Capabilities

- **Authentication & RBAC:** Scrypt-hashed passwords (`salt:hash`), HMAC-SHA256 `HttpOnly` session cookies, Next.js edge middleware route protection (`/customer`, `/vendor`, `/admin`), forgot-password and reset-password flows, and strict customer/vendor/admin isolation.
- **Hybrid Simultaneous Notification + 5-Second Priority Dispatch:**
  - Filters approved, online, unsuspended vendors offering the required service category with available job capacity.
  - Notifies all eligible vendors simultaneously while granting sequential **5-second server-authoritative priority acceptance windows** ordered by distance.
  - Protects against duplicate acceptance via per-request locking (`withRequestLock`).
  - Falls back to an **Open Pool** after all 5-second windows expire without discarding the request.
- **Real Interactive Maps & Locations:** OpenStreetMap + Leaflet (`leaflet`) with browser GPS detection, Nominatim address search/reverse geocoding (`/api/geocode`), draggable map pins, saved customer addresses, and editable vendor shop coordinates.
- **10 MB Media Uploads:** Multipart upload (`POST /api/uploads`) supporting JPEG, JPG, PNG, WEBP, MP4, and MOV up to **10 MB per file**, with real XHR upload progress, previews, authorization checks, and Supabase Storage or persistent local storage.
- **WebRTC Video & Audio Consultation:** Peer-to-peer `RTCPeerConnection` with camera/microphone controls, call lifecycle states (`CALL_REQUESTED`, `RINGING`, `ACCEPTED`, `CONNECTING`, `CONNECTED`, `ENDED`, `REJECTED`, `MISSED`, `FAILED`), backend signaling, and consultation text chat.
- **Quote Bargaining & Negotiation:** Itemized vendor quotations (labour, materials, additional charges, validity), multi-round customer counter-offers and vendor revisions, timestamped negotiation history, and locked acceptance before repair begins.
- **Order Cancellation & Live 13-Stage Tracking:** Customer cancellation across active stages with confirmation, vendor assignment release with customer re-allocation, and Server-Sent Events (`/api/events`) real-time updates.

---

## Environment Variables

Copy [`.env.example`](.env.example) to `.env` and configure as needed:

```env
# Optional: Supabase PostgreSQL + Storage
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Optional: Gemini Vision AI (gemini-2.5-flash)
GEMINI_API_KEY=

# Session Signing Secret
FIXO_SESSION_SECRET=

# Optional: Initial Admin Bootstrap (or create first Admin at /admin)
FIXO_ADMIN_EMAIL=
FIXO_ADMIN_PASSWORD=

# Optional: Resend Email API for Forgot Password emails
RESEND_API_KEY=
FIXO_MAIL_FROM=

# Optional: TURN relay for WebRTC across restrictive NAT/firewalls
NEXT_PUBLIC_TURN_URL=
NEXT_PUBLIC_TURN_USERNAME=
NEXT_PUBLIC_TURN_CREDENTIAL=
```

### Database Setup (Supabase)

1. Open your Supabase project's **SQL Editor**.
2. Run [`supabase/schema.sql`](supabase/schema.sql).
3. *(Optional for 10 MB uploads in Supabase Storage)* Create a Storage bucket named `fixo-media` (public or authenticated). Without that bucket, uploads persist to `data/uploads/` and are served securely through `/api/uploads/[filename]`.

---

## Running the Application

```bash
npm install
npm run dev
```

For **multi-device camera/microphone WebRTC calls over Wi-Fi/LAN** (where browsers block `getUserMedia` on plain `http://<LAN-IP>`), run with HTTPS:

```bash
npm run dev:https
```

Then open `https://<YOUR_HOST_IP>:3000` on each device (accepting the local self-signed certificate prompt).

Or production build & start:

```bash
npm run build
npm run start
```

Check system health at `GET /api/health`.

---

## Known Infrastructure Notes

- **WebRTC Across Restrictive Networks:** Public STUN (`stun.l.google.com`) handles standard NATs and LANs; corporate symmetric NATs or strict cellular firewalls require configuring `NEXT_PUBLIC_TURN_URL`, `NEXT_PUBLIC_TURN_USERNAME`, and `NEXT_PUBLIC_TURN_CREDENTIAL`.
- **Password Reset Emails:** Without `RESEND_API_KEY`, password reset tokens are generated securely on the server; in non-production (`NODE_ENV !== "production"`), a local development preview link is returned so recovery can be tested without SMTP.
- **Live Vendor Movement:** Map markers show saved shop and service coordinates unless live GPS streaming is added.

---

## Verification Commands

```bash
npm run typecheck
npm run test:engine
npm run lint
npm run build
```
