/**
 * How long missions and approvals may take, for both runtimes. No Node modules, so the mission workflow can import it.
 * Missions that build files get `buildDeadline`, since approvals wait on the user.
 */
export const missionDeadline = 600_000
export const buildDeadline = 1_800_000

/** An unanswered approval is declined after this long, so a forgotten prompt cannot hold a mission open. */
export const approvalTimeout = 300_000
