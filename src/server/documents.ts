import "server-only";
import sharp from "sharp";
import { validId } from "./trips";
import type { session } from "./session";
import { fail } from "./tripMutation";
type Client = NonNullable<Awaited<ReturnType<typeof session>>>["client"];
const bucket = "triply-documents";
const maxBytes = 2000000;

export async function validate(file: File) {
  if (!file.size || file.size > maxBytes) return null;
  const bytes = Buffer.from(await file.arrayBuffer());
  if (file.type === "application/pdf" && /\.pdf$/i.test(file.name)) {
    const pdf = bytes.toString("latin1");
    const trailer = /startxref\s+(\d{1,10})\s+%%EOF\s*$/.exec(pdf.slice(-1024));
    if (
      !/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(pdf) ||
      !trailer ||
      !/^(?:xref\s|\d+\s+\d+\s+obj\b)/.test(pdf.slice(Number(trailer[1]))) ||
      !/\b\d{1,10}\s+\d{1,5}\s+obj\b/.test(pdf) ||
      !/endobj\b/.test(pdf) ||
      /\/(?:JavaScript|JS|Launch|EmbeddedFile|OpenAction|RichMedia)\b/i.test(
        pdf,
      )
    )
      return null;
    return bytes;
  }
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return null;
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (!ext || file.type !== "image/" + (ext === "jpg" ? "jpeg" : ext))
    return null;
  try {
    const image = sharp(bytes, {
      limitInputPixels: 16000000,
      failOn: "warning",
    });
    const meta = await image.metadata();
    if ("image/" + meta.format !== file.type || (meta.pages ?? 1) > 1)
      return null;
    const clean = await image.rotate().toBuffer();
    return clean.length <= maxBytes ? clean : null;
  } catch {
    return null;
  }
}

export async function upload(
  client: Client,
  reservation_id: string,
  file: FormDataEntryValue | null,
) {
  const data = file instanceof File ? await validate(file) : null;
  if (!data || !(file instanceof File))
    return fail(
      "Choose a valid PDF, JPEG, PNG or WebP up to 2 MB. Images must be under 16 megapixels. Active PDFs are unsupported.",
    );
  const filename = file.name.replace(/[^\p{L}\p{N} ._()-]/gu, "_").slice(-128);
  const { data: slot, error } = await client
    .from("reservation_files")
    .insert({ reservation_id, filename, mime: file.type, bytes: data.length })
    .select("id")
    .single();
  if (error)
    return fail(
      "Couldn’t reserve space. Limits are 3 files per booking, 10 per trip and 100 overall.",
      409,
    );
  const { error: problem } = await client.storage
    .from(bucket)
    .upload(slot.id, data, {
      contentType: file.type,
      cacheControl: "0",
      upsert: false,
    });
  if (problem) {
    await client.from("reservation_files").delete().eq("id", slot.id);
    return fail("Upload failed. Check Storage and try again.", 503);
  }
  return Response.json({ message: "Document attached." });
}
export async function removeFile(
  client: Client,
  reservation_id: string,
  id: string,
) {
  if (!validId(id)) return fail("Invalid file.");
  const { data } = await client
    .from("reservation_files")
    .select("id")
    .eq("reservation_id", reservation_id)
    .eq("id", id)
    .maybeSingle();
  if (!data) return fail("File unavailable.", 404);
  const { error } = await client.storage.from(bucket).remove([id]);
  if (error) return fail("Storage unavailable. Please retry.", 503);
  const removed = await client
    .from("reservation_files")
    .delete()
    .eq("id", id)
    .select("id")
    .single();
  return removed.error
    ? fail("Reload and retry removing the attachment.", 409)
    : Response.json({ message: "Attachment removed." });
}
export async function download(client: Client, trip: string, id: string) {
  const missing = () => new Response(null, { status: 404 });
  if (!validId(id)) return missing();
  const { data } = await client
    .from("reservation_files")
    .select("mime,bytes,reservations!inner(trip_id)")
    .eq("id", id)
    .eq("reservations.trip_id", trip)
    .maybeSingle();
  if (!data) return missing();
  const result = await client.storage.from(bucket).download(id);
  if (!result.data || result.data.size !== data.bytes) return missing();
  return new Response(result.data.stream(), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Cache-Control": "private, no-store",
      "Content-Disposition":
        'attachment; filename="reservation.' + data.mime.split("/")[1] + '"',
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
