export type LeaveCase = "member" | "handover" | "last";

/**
 * Which of the three leave outcomes applies (D-15), so the confirm can say it in plain words:
 * the only adult leaving deletes the family; the owner leaving hands it to the other adult;
 * anyone else just leaves.
 */
export function leaveCase({ viewerIsOwner, adultCount }: { viewerIsOwner: boolean; adultCount: number }): LeaveCase {
  if (adultCount <= 1) return "last";
  return viewerIsOwner ? "handover" : "member";
}
