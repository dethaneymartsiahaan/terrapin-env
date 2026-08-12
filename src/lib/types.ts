export type ReportCategory =
  | "sampah"
  | "drainase_banjir"
  | "fasilitas_rusak"
  | "jalur_gelap"
  | "ruang_hijau";

export type ReportStatus = "open" | "verified" | "resolved";

export type ActionType = "confirm" | "resolve";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface MapFocus {
  lat: number;
  lng: number;
  zoom?: number;
  ts: number;
}

export interface PersonSummary {
  full_name: string;
  avatar_url: string | null;
}

export interface ReportActivity {
  id: string;
  action_type: ActionType;
  proof_image_url: string | null;
  comment: string | null;
  created_at: string;
  user_id?: string | null;
  user: PersonSummary;
}

export interface Report {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: ReportCategory;
  latitude: number;
  longitude: number;
  address_hint: string;
  image_url: string;
  proof_image_url: string | null;
  status: ReportStatus;
  confirmations_count: number;
  is_hidden: boolean;
  created_at: string;
  updated_at: string;
  reporter: PersonSummary;
  confirmed_by: string[];
  flagged_by: string[];
  activities: ReportActivity[];
}

export interface UserProfile {
  id: string;
  email: string | null;
  full_name: string;
  avatar_url: string | null;
  role: string;
  points: number;
  isAnonymous: boolean;
  provider: "supabase" | "demo";
}

export interface CompressedImage {
  blob: Blob;
  dataUrl: string;
  file: File;
  width: number;
  height: number;
  size: number;
  originalSize: number;
}

export interface ContributorEntry {
  id: string;
  name: string;
  faculty: string;
  weekly: number;
  allTime: number;
}