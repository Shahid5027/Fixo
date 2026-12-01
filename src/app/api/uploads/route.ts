import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { isSupabaseConfigured, uploadMediaToSupabaseStorage } from "@/lib/supabase";
import { MAX_UPLOAD_BYTES } from "@/lib/validation";
import { UploadedMedia } from "@/types/fixo";

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".mp4", ".mov"]);
const ALLOWED_MIME_TO_KIND: Record<string, "image" | "video"> = {
  "image/jpeg": "image",
  "image/jpg": "image",
  "image/png": "image",
  "image/webp": "image",
  "video/mp4": "video",
  "video/quicktime": "video",
};

const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");

export async function POST(request: Request) {
  const auth = await requireAuth(["customer", "vendor", "admin"]);
  if (!auth.ok) return auth.response;

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided in form field 'file'" }, { status: 400 });
    }

    if (file.size <= 0) {
      return NextResponse.json({ error: "File is empty" }, { status: 400 });
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          error: `File "${file.name}" exceeds the 10 MB maximum file size (${(
            file.size /
            (1024 * 1024)
          ).toFixed(2)} MB).`,
        },
        { status: 413 }
      );
    }

    const ext = path.extname(file.name).toLowerCase();
    const mime = file.type.toLowerCase();
    const kind = ALLOWED_MIME_TO_KIND[mime];

    if (!kind || !ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        {
          error: `Unsupported file format (${file.name}). Allowed: JPEG, JPG, PNG, WEBP, MP4, MOV.`,
        },
        { status: 400 }
      );
    }

    const id = `media-${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
    const storedFilename = `${id}${ext}`;
    const storagePath = `requests/${auth.ctx.user.id}/${storedFilename}`;
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Prefer Supabase Storage if configured and bucket exists; otherwise persistent local disk
    if (isSupabaseConfigured()) {
      const publicUrl = await uploadMediaToSupabaseStorage({
        storagePath,
        buffer,
        contentType: mime,
      });
      if (publicUrl) {
        const media: UploadedMedia = {
          id,
          name: file.name,
          mimeType: mime,
          sizeBytes: file.size,
          kind,
          url: publicUrl,
          storagePath,
          storageBackend: "SUPABASE_STORAGE",
          uploadedByUserId: auth.ctx.user.id,
          createdAt: new Date().toISOString(),
        };
        return NextResponse.json({ media }, { status: 201 });
      }
    }

    if (!fs.existsSync(UPLOAD_DIR)) {
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    }
    const localFilePath = path.join(UPLOAD_DIR, storedFilename);
    fs.writeFileSync(localFilePath, buffer);

    const media: UploadedMedia = {
      id,
      name: file.name,
      mimeType: mime,
      sizeBytes: file.size,
      kind,
      url: `/api/uploads/${storedFilename}`,
      storagePath: storedFilename,
      storageBackend: "LOCAL_DISK",
      uploadedByUserId: auth.ctx.user.id,
      createdAt: new Date().toISOString(),
    };

    return NextResponse.json({ media }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Upload failed due to server error" },
      { status: 500 }
    );
  }
}
