import { NextRequest, NextResponse } from "next/server";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ contentId: string }> }
) {
  const { contentId } = await params;
  const { feedback } = await request.json();

  if (!feedback) {
    return NextResponse.json(
      { error: "Feedback is required for regeneration" },
      { status: 400 }
    );
  }

  const { regenerateContent } = await import("@/trigger/process-episode");
  await regenerateContent.trigger({
    contentPieceId: contentId,
    feedback,
  });

  return NextResponse.json({
    message: "Regeneration triggered. New version will appear shortly.",
  });
}
