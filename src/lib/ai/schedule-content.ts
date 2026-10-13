// Compatibility export: schedule content is now validated against engine-owned batches.
export {
  batchSchema as scheduleContentSchema,
  batchPrompt,
  applyBatch,
} from "../schedule/generation";
