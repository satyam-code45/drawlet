import { Router } from "express";
import { createHash } from "node:crypto";
import { getUserId } from "../lib/auth";

export const uploads: Router = Router();

// Signs a Cloudinary upload; the browser then sends the file straight to Cloudinary.
uploads.post("/uploads/sign", async (req, res) => {
  if (!(await getUserId(req))) return void res.status(403).json({ message: "Unauthorized" });

  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: apiSecret } = process.env;
  if (!cloudName || !apiKey || !apiSecret) return void res.status(500).json({ message: "Uploads aren't configured on the server" });

  // Fixed folder, so a signature can't be used to write anywhere else in the account.
  const folder = "drawlet";
  const timestamp = Math.round(Date.now() / 1000);
  const signature = createHash("sha1").update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`).digest("hex");
  return void res.json({ signature, timestamp, apiKey, cloudName, folder });
});
