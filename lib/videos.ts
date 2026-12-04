/**
 * Recipes whose YouTube clips a person has watched and checked against our written steps.
 * Clips for any other recipe stay hidden: the candidate list in content/videos/*.md is unreviewed
 * and several clips cook a different version of the dish. Add a slug here after reviewing it.
 */
export const REVIEWED_VIDEO_SLUGS: ReadonlySet<string> = new Set<string>([]);
