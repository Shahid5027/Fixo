import fs from "node:fs";
import path from "node:path";
import { hashPassword } from "@/lib/auth";
import { advanceRequestPriority } from "@/lib/matching-engine";
import {
  checkSupabaseStatus,
  isSupabaseConfigured,
  loadSnapshotFromSupabase,
  saveSnapshotToSupabase,
  SupabaseStatus,
} from "@/lib/supabase";
import { FixoDatabase, ServiceRequest, UserRole, VendorProfile } from "@/types/fixo";

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "runtime-store.json");

type Subscriber = (event: { type: string; updatedAt: string; requestId?: string }) => void;

const globalState = globalThis as typeof globalThis & {
  __fixoDb?: FixoDatabase;
  __fixoSubscribers?: Set<Subscriber>;
  __fixoSupabaseStatus?: SupabaseStatus;
  __fixoRequestLocks?: Map<string, Promise<unknown>>;
  __fixoPriorityTicker?: ReturnType<typeof setInterval>;
};

export function createEmptyDatabase(): FixoDatabase {
  return {
    version: 1,
    lastUpdatedAt: new Date().toISOString(),
    users: [],
    customerProfiles: [],
    vendorProfiles: [],
    requests: [],
    notifications: [],
    activityLogs: [],
  };
}

function bootstrapEnvAdmin(db: FixoDatabase): boolean {
  const adminEmail = process.env.FIXO_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPass = process.env.FIXO_ADMIN_PASSWORD?.trim();
  if (!adminEmail || !adminPass) return false;

  const exists = db.users.some((u) => u.email.toLowerCase() === adminEmail);
  if (exists) return false;

  db.users.push({
    id: `user-admin-${Date.now()}`,
    email: adminEmail,
    passwordHash: hashPassword(adminPass),
    name: "Platform Administrator",
    phone: "",
    role: "admin",
    createdAt: new Date().toISOString(),
  });
  return true;
}

function getSubscribers(): Set<Subscriber> {
  if (!globalState.__fixoSubscribers) {
    globalState.__fixoSubscribers = new Set();
  }
  return globalState.__fixoSubscribers;
}

export function subscribeToStore(fn: Subscriber): () => void {
  ensurePriorityTicker();
  const subs = getSubscribers();
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}

export function broadcastChange(
  type: string,
  updatedAt: string,
  requestId?: string
): void {
  const subs = getSubscribers();
  for (const fn of subs) {
    try {
      fn({ type, updatedAt, requestId });
    } catch {
      // Ignore closed subscriber stream
    }
  }
}

function readFromDisk(): FixoDatabase | null {
  try {
    if (!fs.existsSync(STORE_PATH)) return null;
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    return JSON.parse(raw) as FixoDatabase;
  } catch {
    return null;
  }
}

function writeToDisk(db: FixoDatabase): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf8");
    fs.renameSync(tmpPath, STORE_PATH);
  } catch {
    // Graceful degradation
  }
}

export async function refreshSupabaseStatus(): Promise<SupabaseStatus> {
  const status = await checkSupabaseStatus();
  globalState.__fixoSupabaseStatus = status;
  return status;
}

function ensurePriorityTicker(): void {
  if (globalState.__fixoPriorityTicker) return;
  globalState.__fixoPriorityTicker = setInterval(() => {
    const db = globalState.__fixoDb;
    if (!db) return;

    const nowMs = Date.now();
    let anyChanged = false;
    for (const req of db.requests) {
      if (req.allocationMode === "PRIORITY_WINDOW") {
        if (advanceRequestPriority(req, db, nowMs)) {
          anyChanged = true;
        }
      }
    }

    if (anyChanged) {
      db.version += 1;
      db.lastUpdatedAt = new Date(nowMs).toISOString();
      writeToDisk(db);
      if (isSupabaseConfigured() && globalState.__fixoSupabaseStatus === "CONNECTED") {
        void saveSnapshotToSupabase(db);
      }
      broadcastChange("PRIORITY_ADVANCED", db.lastUpdatedAt);
    }
  }, 1000);
}

/**
 * Per-request async mutex preventing concurrent vendor accept/reject/cancel races.
 */
export async function withRequestLock<T>(
  requestId: string,
  task: () => Promise<T>
): Promise<T> {
  if (!globalState.__fixoRequestLocks) {
    globalState.__fixoRequestLocks = new Map();
  }
  const locks = globalState.__fixoRequestLocks;
  const previous = locks.get(requestId) ?? Promise.resolve();

  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });

  locks.set(requestId, previous.then(() => current));

  await previous;
  try {
    return await task();
  } finally {
    release();
    if (locks.get(requestId) === current) {
      locks.delete(requestId);
    }
  }
}

export async function getDb(): Promise<FixoDatabase> {
  ensurePriorityTicker();

  if (isSupabaseConfigured()) {
    const status = globalState.__fixoSupabaseStatus ?? (await refreshSupabaseStatus());
    if (status === "CONNECTED") {
      const remote = await loadSnapshotFromSupabase();
      if (remote && (!globalState.__fixoDb || remote.version >= globalState.__fixoDb.version)) {
        globalState.__fixoDb = remote;
      }
    }
  }

  if (!globalState.__fixoDb) {
    const disk = readFromDisk();
    if (disk) {
      globalState.__fixoDb = disk;
    } else {
      const empty = createEmptyDatabase();
      globalState.__fixoDb = empty;
      writeToDisk(empty);
    }
  }

  const db = globalState.__fixoDb;
  let dirty = bootstrapEnvAdmin(db);

  // Server-authoritative lazy evaluation of 5s priority windows
  const nowMs = Date.now();
  for (const req of db.requests) {
    if (req.allocationMode === "PRIORITY_WINDOW") {
      if (advanceRequestPriority(req, db, nowMs)) {
        dirty = true;
      }
    }
  }

  if (dirty) {
    db.version += 1;
    db.lastUpdatedAt = new Date(nowMs).toISOString();
    writeToDisk(db);
    if (isSupabaseConfigured() && globalState.__fixoSupabaseStatus === "CONNECTED") {
      void saveSnapshotToSupabase(db);
    }
  }

  return db;
}

export async function mutateDb<T>(
  eventType: string,
  mutator: (db: FixoDatabase) => T | Promise<T>,
  requestId?: string
): Promise<T> {
  const db = await getDb();
  const result = await mutator(db);
  db.version += 1;
  db.lastUpdatedAt = new Date().toISOString();
  writeToDisk(db);
  if (isSupabaseConfigured()) {
    const saved = await saveSnapshotToSupabase(db);
    if (saved) globalState.__fixoSupabaseStatus = "CONNECTED";
  }
  broadcastChange(eventType, db.lastUpdatedAt, requestId);
  return result;
}

export function getSyncMode(): "SUPABASE" | "SHARED_SERVER" {
  return globalState.__fixoSupabaseStatus === "CONNECTED" ? "SUPABASE" : "SHARED_SERVER";
}

export function getSupabaseStatusSync(): SupabaseStatus {
  return (
    globalState.__fixoSupabaseStatus ??
    (isSupabaseConfigured() ? "SCHEMA_MISSING" : "NOT_CONFIGURED")
  );
}

/**
 * Privacy-preserving request projection:
 * - Admins see everything.
 * - Customers see only their own requests.
 * - Vendors:
 *   - If assigned (`acceptedVendorId === vendorProfile.id`): full customer details.
 *   - If actively notified/in open pool (`VENDOR_NOTIFIED` | `OPEN_POOL`) and in `allocations` and not `REJECTED`:
 *     sees problem details, media, area, distance, AI estimate, and priority status —
 *     with customer phone & exact street address redacted until accepted!
 *   - Otherwise: null (hidden).
 */
export function sanitizeRequestForRole(
  req: ServiceRequest,
  role: UserRole,
  userId: string,
  vendorProfile?: VendorProfile | null
): ServiceRequest | null {
  if (role === "admin") {
    return req;
  }

  if (role === "customer") {
    if (req.customerId !== userId) return null;
    return req;
  }

  if (role === "vendor" && vendorProfile) {
    if (req.acceptedVendorId === vendorProfile.id) {
      return req;
    }

    if (req.status === "VENDOR_NOTIFIED" || req.status === "OPEN_POOL") {
      const myAlloc = req.allocations.find((a) => a.vendorId === vendorProfile.id);
      if (myAlloc && myAlloc.status !== "REJECTED") {
        return {
          ...req,
          customerPhone: "Revealed after acceptance",
          location: {
            ...req.location,
            address: `${req.location.areaName} (Full address revealed after acceptance)`,
          },
          consultation: null,
          quote: null,
        };
      }
    }

    return null;
  }

  return null;
}
