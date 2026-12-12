import { API_URL } from "@/config";

export interface CloudinaryUploadResult {
  secure_url: string;
  width?: number;
  height?: number;
}

interface SignResponse {
  signature: string;
  timestamp: number;
  apiKey: string;
  cloudName: string;
  folder: string;
}

// signed server-side so the secret stays private; bytes go straight from browser to cloudinary
async function getUploadSignature(): Promise<SignResponse> {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  const res = await fetch(`${API_URL}/uploads/sign`, {
    method: "POST",
    headers: token ? { authorization: token } : {},
  });

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? "Couldn't get an upload signature from the server");
  }

  return res.json();
}

export async function uploadToCloudinary(
  file: File,
  resourceType: "image" | "video"
): Promise<CloudinaryUploadResult> {
  const { signature, timestamp, apiKey, cloudName, folder } = await getUploadSignature();

  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", apiKey);
  formData.append("timestamp", String(timestamp));
  formData.append("signature", signature);
  formData.append("folder", folder);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
    { method: "POST", body: formData }
  );

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error?.message ?? `Cloudinary upload failed (${res.status})`);
  }

  return res.json();
}

// swap the delivery path to get frame 0 as a jpg poster
export function cloudinaryVideoPoster(videoUrl: string): string {
  return videoUrl.replace("/upload/", "/upload/so_0/").replace(/\.[^./]+$/, ".jpg");
}
