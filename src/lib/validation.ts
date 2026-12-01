import { z } from "zod";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const MediaPayloadSchema = z.object({
  id: z.string(),
  name: z.string().max(240),
  mimeType: z.string().max(100),
  sizeBytes: z.number().min(1).max(MAX_UPLOAD_BYTES),
  kind: z.enum(["image", "video"]),
  url: z.string().min(1).max(2048),
  storagePath: z.string().min(1).max(512),
  storageBackend: z.enum(["SUPABASE_STORAGE", "LOCAL_DISK"]),
  uploadedByUserId: z.string(),
  createdAt: z.string(),
});
