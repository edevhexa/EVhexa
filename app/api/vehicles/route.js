import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { db, isAdmin } from "@/lib/db";

export const dynamic = "force-dynamic";

const DEFAULT_POPULAR_EVS = [
  { brand: "TATA", model: "Tiago EV", price: 7.99, speed: 120, range: 315, badge: "Popular", photo: "" },
  { brand: "TATA", model: "Punch EV", price: 9.99, speed: 140, range: 421, badge: "Popular", photo: "" },
  { brand: "MG", model: "Comet EV", price: 6.99, speed: 100, range: 230, badge: "City EV", photo: "" },
  { brand: "TATA", model: "Nexon EV", price: 12.49, speed: 150, range: 489, badge: "Bestseller", photo: "" },
];

const VehicleSchema = new mongoose.Schema(
  {
    brand: { type: String, required: true },
    model: { type: String, required: true },
    price: { type: Number, required: true },
    speed: { type: Number, required: true },
    range: { type: Number, required: true },
    badge: { type: String, default: "" },
    photo: { type: String, default: "" },
  },
  { timestamps: true }
);

const Vehicle = mongoose.models.Vehicle || mongoose.model("Vehicle", VehicleSchema);

export async function GET() {
  try {
    await db();
    let list = await Vehicle.find().sort({ createdAt: 1 }).lean();
    if (!list.length) {
      try {
        await Vehicle.insertMany(DEFAULT_POPULAR_EVS);
        list = await Vehicle.find().sort({ createdAt: 1 }).lean();
      } catch {
        return NextResponse.json(DEFAULT_POPULAR_EVS);
      }
    }
    return NextResponse.json(list);
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to load vehicles" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    if (!isAdmin(req)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    await db();
    const body = await req.json();
    if (!body?.brand || !body?.model) {
      return NextResponse.json({ error: "Brand and Model are required" }, { status: 400 });
    }
    const created = await Vehicle.create({
      brand: String(body.brand).trim(),
      model: String(body.model).trim(),
      price: Number(body.price) || 0,
      speed: Number(body.speed) || 0,
      range: Number(body.range) || 0,
      badge: String(body.badge || "").trim(),
      photo: String(body.photo || "").trim(),
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to save EV" }, { status: 500 });
  }
}

export async function PUT(req) {
  try {
    if (!isAdmin(req)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    await db();
    const body = await req.json();
    const { _id, ...rest } = body || {};
    if (!_id) {
      return NextResponse.json({ error: "Vehicle ID is required" }, { status: 400 });
    }
    if (!mongoose.Types.ObjectId.isValid(_id)) {
      return NextResponse.json({ error: "Invalid Vehicle ID" }, { status: 400 });
    }
    const updateDoc = {
      ...(rest.brand !== undefined ? { brand: String(rest.brand).trim() } : {}),
      ...(rest.model !== undefined ? { model: String(rest.model).trim() } : {}),
      ...(rest.price !== undefined ? { price: Number(rest.price) || 0 } : {}),
      ...(rest.speed !== undefined ? { speed: Number(rest.speed) || 0 } : {}),
      ...(rest.range !== undefined ? { range: Number(rest.range) || 0 } : {}),
      ...(rest.badge !== undefined ? { badge: String(rest.badge || "").trim() } : {}),
      ...(rest.photo !== undefined ? { photo: String(rest.photo || "").trim() } : {}),
    };
    const updated = await Vehicle.findByIdAndUpdate(_id, updateDoc, { new: true }).lean();
    if (!updated) {
      return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    }
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to update EV" }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    if (!isAdmin(req)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    await db();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Vehicle ID is required" }, { status: 400 });
    }
    await Vehicle.findByIdAndDelete(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Failed to delete EV" }, { status: 500 });
  }
}
