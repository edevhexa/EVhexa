import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { db, isAdmin } from "@/lib/db";
import { Article } from "@/models";

export const dynamic = "force-dynamic";

// body: {action:"like"|"dislike"|"unlike"|"undislike"} or {action:"comment",name,text}
export async function POST(req, { params }) {
  try {
    await db();
    const b = await req.json();
    let u;
    if (b.action === "comment") {
      const name = String(b.name || "").trim().slice(0, 60), text = String(b.text || "").trim().slice(0, 1000);
      if (!name || !text) return NextResponse.json({ error: "Name and comment required" }, { status: 400 });
      u = { $push: { comments: { name, text } } };
    } else {
      const map = { like: { likes: 1 }, unlike: { likes: -1 }, dislike: { dislikes: 1 }, undislike: { dislikes: -1 } };
      if (!map[b.action]) return NextResponse.json({ error: "Bad action" }, { status: 400 });
      u = { $inc: map[b.action] };
    }
    const updated = await Article.findByIdAndUpdate(params.id, u, { new: true }).lean();
    if (!updated) return NextResponse.json({ error: "Article not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to update article" }, { status: 500 });
  }
}

// Admin: edit a published article (slug stays the same so SEO links never break)
export async function PUT(req, { params }) {
  try {
    if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!mongoose.Types.ObjectId.isValid(params.id)) {
      return NextResponse.json({ error: "Invalid Article ID" }, { status: 400 });
    }
    await db();
    const body = await req.json();
    const updateDoc = {
      title: String(body?.title || "").trim(),
      author: String(body?.author || "").trim(),
      image: String(body?.image || "").trim(),
      content: String(body?.content || "").trim(),
      metaDescription: String(body?.metaDescription || "").trim(),
    };
    if (!updateDoc.title || !updateDoc.author || !updateDoc.content) {
      return NextResponse.json({ error: "Title, author and content are required" }, { status: 400 });
    }
    const updated = await Article.findByIdAndUpdate(params.id, updateDoc, { new: true }).lean();
    if (!updated) return NextResponse.json({ error: "Article not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to update article" }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  try {
    if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    await db();
    await Article.findByIdAndDelete(params.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to delete article" }, { status: 500 });
  }
}
