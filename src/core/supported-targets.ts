/** Target ids that have an adapter in this build (CLI help and validation). */
export const SUPPORTED_TARGET_IDS = ["cursor"] as const;

export function supportedTargetsHelpText(): string {
  return SUPPORTED_TARGET_IDS.join(", ");
}
