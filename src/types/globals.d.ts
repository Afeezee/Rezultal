export {};

// App-level role stored in Clerk `publicMetadata.role`. Coarse-grained:
// the finer lecturer|hod distinction lives in the `staff` table (Step 3).
export type Role = "student" | "staff" | "admin";

declare global {
  // Requires a Clerk session-token claim `role = {{user.public_metadata.role}}`
  // (configured in the Clerk dashboard → Sessions → Customize session token →
  // Claims editor). Deliberately a flat top-level claim, not the whole
  // `public_metadata` object nested under a `metadata` key — Clerk's own
  // guidance is to add individual fields rather than the full object, to stay
  // well under the session token's ~1.2KB custom-claims budget.
  // This lets middleware read the role from the JWT without a DB/API round-trip.
  interface CustomJwtSessionClaims {
    role?: Role;
  }

  interface UserPublicMetadata {
    role?: Role;
    // Set when a (default-student) user requests a staff upgrade from their
    // dashboard; cleared when an admin grants a role. "rejected" means an
    // admin explicitly declined the request. `null` is Clerk's deletion
    // sentinel — passing it in updateUserMetadata removes the key.
    roleStatus?: "pending_staff" | "rejected" | null;
    // A matric number this user claims is theirs, awaiting admin approval
    // (set when self-claiming couldn't be auto-verified by email match).
    matricClaim?: string | null;
    // Full details submitted with a student claim, so an admin can either
    // link to an existing (unlinked) imported record or create a brand-new
    // one if no match exists. Cleared once the claim is approved/rejected.
    studentClaimDetails?: {
      matricNo: string;
      name: string;
      departmentId: string;
      level: number;
      email?: string | null;
      session: string;
    } | null;
    // Requested department + subrole for a pending staff-access request
    // (set alongside roleStatus = "pending_staff"). Cleared on
    // approval/rejection.
    staffRequest?: {
      departmentId: string;
      subrole: "lecturer" | "hod";
      note?: string | null;
    } | null;
  }
}
