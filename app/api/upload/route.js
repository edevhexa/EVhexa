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

// Supports BOTH:
// 1) multipart/form-data -> direct server-side upload to Cloudinary (returns secure_url automatically)
// 2) JSON / empty POST   -> returns signed upload params for large files (videos > 4MB)
export async function POST(req) {
  try {
    if (!isAdmin(req)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const cloud = cleanEnv(process.env.CLOUDINARY_CLOUD_NAME, "CLOUDINARY_CLOUD_NAME");
    const key = cleanEnv(process.env.CLOUDINARY_API_KEY, "CLOUDINARY_API_KEY");
    const secret = cleanEnv(process.env.CLOUDINARY_API_SECRET, "CLOUDINARY_API_SECRET");

    if (!cloud || !key || !secret) {
      return NextResponse.json(
        { error: "Cloudinary credentials missing on Vercel. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET." },
        { status: 500 }
      );
    }

    const contentType = req.headers.get("content-type") || "";
    const timestamp = Math.round(Date.now() / 1000);

    // 1) Direct image/file upload via multipart/form-data
    if (contentType.includes("multipart/form-data")) {
      const incoming = await req.formData();
      const file = incoming.get("file");

      if (!file || typeof file.arrayBuffer !== "function") {
        return NextResponse.json({ error: "No file received" }, { status: 400 });
      }

      const signature = signCloudinary({ timestamp }, secret);
      const fd = new FormData();
      fd.append("file", file);
      fd.append("api_key", key);
      fd.append("timestamp", String(timestamp));
      fd.append("signature", signature);

      const cldRes = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/auto/upload`, {
        method: "POST",
        body: fd,
      });

      const data = await cldRes.json().catch(() => ({}));

      if (!cldRes.ok || !data.secure_url) {
        const reason = data?.error?.message || `HTTP ${cldRes.status}`;
        return NextResponse.json(
          { error: `Cloudinary (${cloud} | key:${key.slice(0, 4)}***): ${reason}` },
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

    // 2) Signed params for large videos (> 4MB)
    const folder = "ev-hexa";
    const signature = signCloudinary({ folder, timestamp }, secret);
    return NextResponse.json({ cloud, key, timestamp, signature, folder });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Upload failed" }, { status: 500 });
  }
}