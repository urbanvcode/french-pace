// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { failure } from "@/lib/http";
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}) {
  try{const {id}=await params;return Response.json(await db.vocabularyItem.findUniqueOrThrow({where:{id}}));}catch(error){return failure(error);}
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const item = await db.vocabularyItem.update({
      where: { id },
      data: { saved: false },
      select: { id: true, french: true },
    });
    return Response.json({ success: true, item });
  } catch (error) {
    return failure(error);
  }
}
