import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, SESSION_COOKIE_NAME, signSessionToken, toPublicUser } from "@/lib/auth";
import { SERVICE_CATEGORIES } from "@/lib/categories";
import { mutateDb } from "@/lib/store";
import { ServiceCategoryId, User, VendorProfile } from "@/types/fixo";

const ValidCategoryIds = SERVICE_CATEGORIES.map((c) => c.id) as [
  ServiceCategoryId,
  ...ServiceCategoryId[],
];

const RegisterSchema = z.discriminatedUnion("role", [
  z.object({
    role: z.literal("customer"),
    name: z.string().min(2).max(80),
    email: z.string().email(),
    phone: z.string().min(8).max(20),
    password: z.string().min(6, "Password must be at least 6 characters").max(72),
    areaName: z.string().min(2).max(100),
    address: z.string().min(5).max(240),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    locationSource: z.enum(["GPS", "MAP_PIN", "MANUAL"]).default("MAP_PIN"),
  }),
  z.object({
    role: z.literal("vendor"),
    fullName: z.string().min(2).max(80),
    email: z.string().email(),
    phone: z.string().min(8).max(20),
    password: z.string().min(6, "Password must be at least 6 characters").max(72),
    shopName: z.string().min(2).max(100),
    areaName: z.string().min(2).max(100),
    shopAddress: z.string().min(5).max(240),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    shopPhotoUrl: z.string().max(1500000).optional(),
    categories: z.array(z.enum(ValidCategoryIds)).min(1, "Select at least one service category"),
    yearsExperience: z.number().min(0).max(60),
    maxActiveJobs: z.number().int().min(1).max(10).default(3),
    identityDocumentNote: z.string().max(160).optional(),
  }),
]);

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration fields" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const now = new Date().toISOString();

    const outcome = await mutateDb("USER_REGISTERED", (db) => {
      const normalizedEmail = data.email.trim().toLowerCase();
      if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        return { error: "An account with this email already exists", status: 409 as const };
      }

      if (data.role === "customer") {
        const userId = `user-cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const newUser: User = {
          id: userId,
          email: normalizedEmail,
          passwordHash: hashPassword(data.password),
          name: data.name.trim(),
          phone: data.phone.trim(),
          role: "customer",
          createdAt: now,
        };
        const customerProfile = {
          userId,
          defaultArea: data.areaName.trim(),
          defaultAddress: data.address.trim(),
          lat: data.lat,
          lng: data.lng,
          savedAddresses: [
            {
              id: `addr-${Date.now()}`,
              label: "Primary",
              areaName: data.areaName.trim(),
              address: data.address.trim(),
              lat: data.lat,
              lng: data.lng,
              isDefault: true,
              source: data.locationSource,
            },
          ],
        };
        db.users.push(newUser);
        db.customerProfiles.push(customerProfile);
        db.activityLogs.unshift({
          id: `act-${Date.now()}`,
          actorRole: "customer",
          actorName: newUser.name,
          eventType: "CUSTOMER_REGISTERED",
          message: `Customer ${newUser.name} registered (${customerProfile.defaultArea})`,
          createdAt: now,
        });
        return { user: newUser, customerProfile, vendorProfile: null };
      }

      const userId = `user-vend-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const vendorId = `vend-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newUser: User = {
        id: userId,
        email: normalizedEmail,
        passwordHash: hashPassword(data.password),
        name: data.fullName.trim(),
        phone: data.phone.trim(),
        role: "vendor",
        createdAt: now,
      };

      const vendorProfile: VendorProfile = {
        id: vendorId,
        userId,
        fullName: data.fullName.trim(),
        phone: data.phone.trim(),
        shopName: data.shopName.trim(),
        shopPhotoUrl: data.shopPhotoUrl || "",
        categories: data.categories,
        yearsExperience: data.yearsExperience,
        location: {
          areaName: data.areaName.trim(),
          address: data.shopAddress.trim(),
          lat: data.lat,
          lng: data.lng,
          updatedAt: now,
        },
        isOnline: true,
        isSuspended: false,
        maxActiveJobs: data.maxActiveJobs,
        approvalStatus: "PENDING",
        identityVerificationStatus: data.identityDocumentNote?.trim()
          ? "SUBMITTED"
          : "UNVERIFIED",
        ratingAverage: 0,
        ratingCount: 0,
        completedJobsCount: 0,
        createdAt: now,
      };

      db.users.push(newUser);
      db.vendorProfiles.push(vendorProfile);
      db.activityLogs.unshift({
        id: `act-${Date.now()}`,
        actorRole: "vendor",
        actorName: vendorProfile.shopName,
        eventType: "VENDOR_REGISTERED",
        message: `Vendor ${vendorProfile.fullName} (${vendorProfile.shopName}) registered in ${vendorProfile.location.areaName} — pending approval`,
        createdAt: now,
      });

      return { user: newUser, customerProfile: null, vendorProfile };
    });

    if ("error" in outcome) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    const token = signSessionToken({
      userId: outcome.user.id,
      role: outcome.user.role,
      iat: Date.now(),
    });

    const res = NextResponse.json(
      {
        user: toPublicUser(outcome.user),
        customerProfile: outcome.customerProfile,
        vendorProfile: outcome.vendorProfile,
      },
      { status: 201 }
    );

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch {
    return NextResponse.json({ error: "Malformed registration request" }, { status: 400 });
  }
}
