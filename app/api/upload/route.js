import { NextResponse } from "next/server";
import crypto from "crypto";
import { isAdmin } from "@/lib/db";

export const dynamic = "force-dynamic";

function cleanEnv(raw, keyName) {
  let v = String(raw || "").trim();
  v = v.replace(new RegExp(`^${keyName}\\s*=\\s*`, "i"), "").trim();
  v = v.replace(/^["']|["']$/g, "").trim();
  return v.replace(/\s+/g, "");
}

function signCloudinary(params, apiSecret) {
  const sorted = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== "")
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return crypto.createHash("sha1").update(sorted + apiSecret).digest("hex");
}

export async function POST(req) {
  try {
    if (!isAdmin(req)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const cloud = cleanEnv(process.env.CLOUDINARY_CLOUD_NAME, "CLOUDINARY_CLOUD_NAME");
    const key = cleanEnv(process.env.CLOUDINARY_API_KEY, "CLOUDINARY_API_KEY");
    const secret = cleanEnv(process.env.CLOUDINARY_API_SECRET, "CLOUDINARY_API_SECRET");
    const preset = cleanEnv(process.env.CLOUDINARY_UPLOAD_PRESET, "CLOUDINARY_UPLOAD_PRESET") || "evhexa_unsigned";

    if (!cloud) {
      return NextResponse.json(
        { error: "CLOUDINARY_CLOUD_NAME missing on Vercel." },
        { status: 500 }
      );
    }

    const contentType = req.headers.get("content-type") || "";
    const timestamp = Math.round(Date.now() / 1000);

    // 1) Direct upload via Unsigned Upload Preset (bypasses API key create restriction)
    if (contentType.includes("multipart/form-data")) {
      const incoming = await req.formData();
      const file = incoming.get("file");

      if (!file || typeof file.arrayBuffer !== "function") {
        return NextResponse.json({ error: "No file received" }, { status: 400 });
      }

      const fd = new FormData();
      fd.append("file", file);
      fd.append("upload_preset", preset);

      const cldRes = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/auto/upload`, {
        method: "POST",
        body: fd,
      });

      const data = await cldRes.json().catch(() => ({}));

      if (!cldRes.ok || !data.secure_url) {
        const reason = data?.error?.message || `HTTP ${cldRes.status}`;
        return NextResponse.json(
          { error: `Cloudinary (${cloud} | preset:${preset}): ${reason}` },
          { status: cldRes.status || 500 }
        );
      }

      return NextResponse.json({
        secure_url: data.secure_url,
        url: data.secure_url,
        public_id: data.public_id,
        resource_type: data.resource_type,
        width: data.width || 0,
        height: data.height || 0,
      });
    }

    // 2) Params for large files (> 4MB)
    const folder = "ev-hexa";
    const signature = secret ? signCloudinary({ folder, timestamp }, secret) : "";
    return NextResponse.json({ cloud, key, timestamp, signature, folder, upload_preset: preset });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Upload failed" }, { status: 500 });
  }
}
