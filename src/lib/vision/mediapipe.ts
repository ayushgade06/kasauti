"use client";
import type { PoseLandmarker, ImageSegmenter } from "@mediapipe/tasks-vision";

/**
 * Lazy singleton for the two on-device models (self-hosted under /public, Apache-2.0).
 * Runs on the main thread (decision D3): initialised when the user starts a flow, so loading overlaps the render wait.
 */
type Models = { pose: PoseLandmarker; seg: ImageSegmenter };
let loading: Promise<Models> | null = null;

export function loadVision(): Promise<Models> {
  loading ??= (async () => {
    const { FilesetResolver, PoseLandmarker, ImageSegmenter } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const make = async (delegate: "GPU" | "CPU") => ({
      pose: await PoseLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: "/models/pose_landmarker_full.task", delegate },
        runningMode: "IMAGE", numPoses: 3, minPoseDetectionConfidence: 0.5,
      }),
      seg: await ImageSegmenter.createFromOptions(files, {
        baseOptions: { modelAssetPath: "/models/selfie_multiclass_256x256.tflite", delegate },
        runningMode: "IMAGE", outputCategoryMask: true, outputConfidenceMasks: false,
      }),
    });
    try {
      return await make("GPU");
    } catch {
      return make("CPU");
    }
  })().catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}
