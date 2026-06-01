import { task } from "@trigger.dev/sdk/v3";
import { createServiceClient } from "@/lib/supabase/server";
import { transcribe } from "@/lib/transcription";
import { extractFromTranscript } from "@/lib/anthropic/extract";
import {
  generateContent,
  CONTENT_TYPE_QUANTITIES,
} from "@/lib/anthropic/generate";
import { scoreMoments, toClipRows } from "@/lib/anthropic/score-moments";
import { notifyAll } from "@/lib/notifications/notify";
import { slack } from "@/lib/notifications/slack";
import {
  ContentType,
  VoiceProfile,
  EpisodeExtraction,
} from "@/types/database";

const ALL_CONTENT_TYPES: ContentType[] = [
  "linkedin_post",
  "linkedin_carousel",
  "tweet",
  "thread",
  "newsletter",
  "show_notes",
  "youtube_description",
  "blog_post",
];

// ============================================
// MAIN PIPELINE: Process Episode End-to-End
// ============================================

export const processEpisode = task({
  id: "process-episode",
  retry: { maxAttempts: 3 },
  run: async (payload: { episodeId: string }) => {
    const supabase = createServiceClient();
    const { episodeId } = payload;

    // Load episode + show data
    const { data: episode, error: epError } = await supabase
      .from("episodes")
      .select("*, shows(*)")
      .eq("id", episodeId)
      .single();

    if (epError || !episode) {
      throw new Error(`Episode not found: ${episodeId}`);
    }

    const show = episode.shows;
    const voiceProfile = show.voice_profile as VoiceProfile;

    try {
      // === STEP 1: TRANSCRIBE ===
      await supabase
        .from("episodes")
        .update({ status: "transcribing" })
        .eq("id", episodeId);

      const transcription = await transcribe(episode.audio_url);
      // transcription.words now carries word-level timestamps (+ speakers when
      // diarization ran) — used in Phase 2 to snap clip cuts to word boundaries
      // and drive karaoke captions in Remotion.

      await supabase
        .from("episodes")
        .update({
          transcript: transcription.transcript,
          duration_seconds: Math.round(transcription.duration),
          status: "extracting",
        })
        .eq("id", episodeId);

      await slack.transcriptionComplete(show.name, episode.title);

      // === STEP 2: EXTRACT ===
      const extraction = await extractFromTranscript(
        transcription.transcript,
        show.name
      );

      await supabase
        .from("episodes")
        .update({
          extraction: extraction as unknown as Record<string, unknown>,
          status: "generating",
        })
        .eq("id", episodeId);

      // === STEP 3: GENERATE ALL CONTENT ===
      // Load custom prompt templates for this show
      const { data: templates } = await supabase
        .from("prompt_templates")
        .select("*")
        .or(`show_id.eq.${show.id},show_id.is.null`);

      const templateMap = new Map<ContentType, string>();
      // Global defaults first, then show-specific overrides
      templates
        ?.sort((a, b) => (a.show_id ? 1 : 0) - (b.show_id ? 1 : 0))
        .forEach((t) => templateMap.set(t.content_type, t.template));

      // Score clip-worthy moments in parallel with content generation.
      // Non-fatal: if scoring fails, the text content still ships.
      const clipScoringPromise = scoreMoments({
        transcript: transcription.transcript,
        showName: show.name,
      })
        .then(async (moments) => {
          if (moments.length > 0) {
            await supabase
              .from("clip_candidates")
              .insert(toClipRows(moments, episodeId, show.id, "sonnet"));
          }
          return moments.length;
        })
        .catch((e) => {
          console.error("clip scoring failed:", e);
          return 0;
        });

      // Generate all content types in parallel
      const contentTypes = [...ALL_CONTENT_TYPES];

      // Add clip descriptions based on extraction
      if (extraction.clip_candidates.length > 0) {
        contentTypes.push("clip_description");
      }

      const generationPromises = contentTypes.map(async (contentType) => {
        const quantity =
          contentType === "clip_description"
            ? extraction.clip_candidates.length
            : CONTENT_TYPE_QUANTITIES[contentType];

        if (quantity === 0) return [];

        const pieces = await generateContent({
          contentType,
          extraction,
          voiceProfile,
          showName: show.name,
          episodeTitle: episode.title,
          promptTemplate: templateMap.get(contentType),
          quantity,
        });

        return pieces.map((body) => ({
          episode_id: episodeId,
          show_id: show.id,
          type: contentType,
          body,
          status: "draft" as const,
          version: 1,
        }));
      });

      const allContentArrays = await Promise.all(generationPromises);
      const allContent = allContentArrays.flat();

      // Insert all content pieces
      if (allContent.length > 0) {
        await supabase.from("content_pieces").insert(allContent);
      }

      // Ensure clip candidates are persisted before we mark the episode done.
      const clipCount = await clipScoringPromise;

      // Update episode status
      await supabase
        .from("episodes")
        .update({ status: "generated" })
        .eq("id", episodeId);

      // Notify everyone
      const dashboardUrl = `${process.env.NEXT_PUBLIC_APP_URL}/episodes/${episodeId}`;
      await notifyAll({
        showId: show.id,
        showName: show.name,
        episodeTitle: episode.title,
        event: "generated",
        pieceCount: allContent.length,
        dashboardUrl,
      });

      return { episodeId, contentCount: allContent.length, clipCount };
    } catch (error) {
      // Update episode status on failure
      await supabase
        .from("episodes")
        .update({ status: "ingested" })
        .eq("id", episodeId);

      await slack.pipelineError(
        show.name,
        "process-episode",
        error instanceof Error ? error.message : String(error)
      );

      throw error;
    }
  },
});

// ============================================
// REGENERATE: Re-generate a single content piece with feedback
// ============================================

export const regenerateContent = task({
  id: "regenerate-content",
  retry: { maxAttempts: 2 },
  run: async (payload: { contentPieceId: string; feedback: string }) => {
    const supabase = createServiceClient();
    const { contentPieceId, feedback } = payload;

    // Load the content piece + episode + show
    const { data: piece } = await supabase
      .from("content_pieces")
      .select("*, episodes(*, shows(*))")
      .eq("id", contentPieceId)
      .single();

    if (!piece) throw new Error(`Content piece not found: ${contentPieceId}`);

    const episode = piece.episodes;
    const show = episode.shows;
    const extraction = episode.extraction as EpisodeExtraction;
    const voiceProfile = show.voice_profile as VoiceProfile;

    // Load custom template if exists
    const { data: template } = await supabase
      .from("prompt_templates")
      .select("template")
      .or(`show_id.eq.${show.id},show_id.is.null`)
      .eq("content_type", piece.type)
      .order("show_id", { ascending: false, nullsFirst: false })
      .limit(1)
      .single();

    const [newBody] = await generateContent({
      contentType: piece.type,
      extraction,
      voiceProfile,
      showName: show.name,
      episodeTitle: episode.title,
      promptTemplate: template?.template,
      quantity: 1,
      feedback,
    });

    // Insert as new version
    await supabase.from("content_pieces").insert({
      episode_id: piece.episode_id,
      show_id: piece.show_id,
      type: piece.type,
      body: newBody,
      status: "draft",
      version: piece.version + 1,
      parent_id: piece.id,
      feedback,
    });

    return { contentPieceId, newVersion: piece.version + 1 };
  },
});
