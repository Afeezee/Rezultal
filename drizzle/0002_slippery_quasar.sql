CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_clerk_user_id" text NOT NULL,
	"action" text NOT NULL,
	"target_type" text,
	"target_id" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "audit_log_admin_select" ON "audit_log" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "audit_log_admin_insert" ON "audit_log" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "audit_log_admin_update" ON "audit_log" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "audit_log_admin_delete" ON "audit_log" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());