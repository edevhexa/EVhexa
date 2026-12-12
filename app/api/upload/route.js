import { NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { isAdmin } from "@/lib/db";

export const dynamic = "force-dynamic";

function cleanEnv(raw, keyName) {
  let v = String(raw || "").trim();
  const prefix = new RegExp(`^${keyName}\s*=\s*`, "i");
  v = v.replace(prefix, "").trim();
  v = v.replace(/^["']|["']$/g, "").trim();
  return v.replace(/\s+/g, "");
}

function getCloudinaryConfig() {
  const cloud_name = cleanEnv(process.env.CLOUDINARY_CLOUD_NAME, "CLOUDINARY_CLOUD_NAME");
  const api_key = cleanEnv(process.env.CLOUDINARY_API_KEY, "CLOUDINARY_API_KEY");
  const api_secret = cleanEnv(process.env.CLOUDINARY_API_SECRET, "CLOUDINARY_API_SECRET");
  return { cloud_name, api_key, api_secret };
}

function uploadBufferToCloudinary(buffer, options) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
    stream.end(buffer);
  });
}

function formatCloudinaryError(err) {
  const raw = err?.message || err?.error?.message || "Cloudinary upload failed";
  if (/missing permissions|actions=\["create"\]|prodenv:/i.test(raw)) {
    return (
      "Cloudinary permission/key error: " +
      raw +
      " — Vercel Environment Variables mein CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY aur CLOUDINARY_API_SECRET same Cloudinary account se bina kisi space/tab ke daal kar Redeploy karein."
    );
  }
  return raw;
}

// Supports BOTH:
// 1) multipart/form-data -> direct server-side upload to Cloudinary (returns secure_url automatically)
// 2) JSON / empty POST   -> returns signed upload params for large files (videos > 4MB)
export async function POST(req) {
  try {
    if (!isAdmin(req)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { cloud_name, api_key, api_secret } = getCloudinaryConfig();
    if (!cloud_name || !api_key || !api_secret) {
      return NextResponse.json(
        { error: "Cloudinary credentials missing. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET." },
        { status: 500 }
      );
    }

    cloudinary.config({ cloud_name, api_key, api_secret, secure: true });

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      const rawFolder = String(formData.get("folder") || "ev-hexa").trim().replace(/[^a-zA-Z0-9/_-]/g, "");
      const folder = rawFolder || "ev-hexa";

      if (!file || typeof file.arrayBuffer !== "function") {
        return NextResponse.json({ error: "No file received" }, { status: 400 });
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      let uploaded;
      try {
        uploaded = await uploadBufferToCloudinary(buffer, {
          folder,
          resource_type: "auto",
          use_filename: true,
          unique_filename: true,
        });
      } catch (firstErr) {
        // Fallback once without folder in case Dynamic Folder mode / API key restricts folder creation
        if (/missing permissions|actions=\["create"\]|folder/i.test(firstErr?.message || "")) {
          uploaded = await uploadBufferToCloudinary(buffer, {
            resource_type: "auto",
            use_filename: true,
            unique_filename: true,
          });
        } else {
          throw firstErr;
        }
      }

      return NextResponse.json({
        secure_url: uploaded.secure_url,
        url: uploaded.secure_url,
        public_id: uploaded.public_id,
        resource_type: uploaded.resource_type,
        width: uploaded.width || 0,
        height: uploaded.height || 0,
      });
    }

    const timestamp = Math.round(Date.now() / 1000);
    const folder = "ev-hexa";
    const signature = cloudinary.utils.api_sign_request({ folder, timestamp }, api_secret);
    return NextResponse.json({
      cloud: cloud_name,
      key: api_key,
      timestamp,
      signature,
      folder,
    });
  } catch (err) {
    return NextResponse.json({ error: formatCloudinaryError(err) }, { status: 500 });
  }
}
