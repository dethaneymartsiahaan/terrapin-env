import { isSupabaseConfigured, supabase, translateSupabaseError } from "./supabaseClient";

export interface UploadImageResult {
  url: string | null;
  error?: string;
}

/**
 * Uploads compressed JPEG to external Supabase bucket `report-images` using
 * exact path `${userId}/${reportId}/${timestamp}.jpg` or `proof-${timestamp}.jpg`.
 */
export async function uploadReportImage(params: {
  file?: File;
  blob?: Blob;
  userId: string;
  reportId: string;
  kind?: "report" | "proof";
}): Promise<UploadImageResult> {
  if (!isSupabaseConfigured || !supabase) {
    return { url: null };
  }

  const body = params.file ?? params.blob;
  if (!body) {
    return { url: null, error: "Berkas gambar tidak ditemukan." };
  }

  try {
    const timestamp = Date.now();
    const folder = `${params.userId}/${params.reportId}`;
    const fileName = params.kind === "proof" ? `proof-${timestamp}.jpg` : `${timestamp}.jpg`;
    const path = `${folder}/${fileName}`;

    const { error } = await supabase.storage.from("report-images").upload(path, body, {
      cacheControl: "3600",
      upsert: false,
      contentType: "image/jpeg",
    });

    if (error) {
      return {
        url: null,
        error: translateSupabaseError(
          error,
          "Gagal mengunggah foto ke penyimpanan Supabase (report-images).",
        ),
      };
    }

    const { data } = supabase.storage.from("report-images").getPublicUrl(path);
    return { url: data?.publicUrl ?? null };
  } catch (err) {
    return {
      url: null,
      error: translateSupabaseError(err, "Gagal mengunggah foto. Periksa koneksi internet."),
    };
  }
}