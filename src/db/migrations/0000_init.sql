CREATE TABLE "api_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" varchar(255) NOT NULL,
	"name" varchar(255) NOT NULL,
	"key_hash" varchar(255) DEFAULT 'sha256_only' NOT NULL,
	"key_lookup_hash" varchar(64) NOT NULL,
	"key_prefix" varchar(10) NOT NULL,
	"scopes" text[] DEFAULT '{"prompts:read","prompts:write","versions:write"}' NOT NULL,
	"revoked_at" timestamp,
	"expires_at" timestamp,
	"last_used_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"test_case_id" uuid NOT NULL,
	"run_number" integer NOT NULL,
	"status" varchar(16) NOT NULL,
	"actual_output" text,
	"judge_reason" text,
	"error_message" text,
	"exec_model" varchar(255),
	"judge_model" varchar(255),
	"exec_tokens_in" integer,
	"exec_tokens_out" integer,
	"judge_tokens_in" integer,
	"judge_tokens_out" integer,
	"exec_duration_ms" integer,
	"judge_duration_ms" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "compare_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"prompt_id" uuid NOT NULL,
	"version_a_id" uuid NOT NULL,
	"version_b_id" uuid NOT NULL,
	"split" varchar(16) NOT NULL,
	"runs_per_case" integer NOT NULL,
	"verdict" varchar(20) NOT NULL,
	"gap_points" double precision NOT NULL,
	"ci_low" double precision NOT NULL,
	"ci_high" double precision NOT NULL,
	"error_rate_a" double precision NOT NULL,
	"error_rate_b" double precision NOT NULL,
	"total_tokens_in" integer,
	"total_tokens_out" integer,
	"total_duration_ms" integer,
	"weak_judge_warning" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "held_out_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"prompt_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"compare_report_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "human_labels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"attempt_id" uuid NOT NULL,
	"label" varchar(16) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "judge_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"prompt_id" uuid NOT NULL,
	"judge_model" varchar(255) NOT NULL,
	"sample_size" integer NOT NULL,
	"raw_agreement" double precision NOT NULL,
	"cohens_kappa" double precision NOT NULL,
	"order_swap_flip_rate" double precision NOT NULL,
	"repeat_flip_rate" double precision NOT NULL,
	"tokens_in" integer,
	"tokens_out" integer,
	"duration_ms" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prompts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"owner_id" varchar(255) NOT NULL,
	"is_public" boolean DEFAULT false NOT NULL,
	"current_version_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "test_cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"prompt_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"input_text" text NOT NULL,
	"expected_criteria" text NOT NULL,
	"split" varchar(16) DEFAULT 'dev' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"prompt_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"content" text NOT NULL,
	"bundle" jsonb,
	"commit_message" varchar(500),
	"created_by" varchar(255) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"variables" text[] DEFAULT '{}' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_version_id_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_test_case_id_test_cases_id_fk" FOREIGN KEY ("test_case_id") REFERENCES "public"."test_cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compare_reports" ADD CONSTRAINT "compare_reports_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compare_reports" ADD CONSTRAINT "compare_reports_version_a_id_versions_id_fk" FOREIGN KEY ("version_a_id") REFERENCES "public"."versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compare_reports" ADD CONSTRAINT "compare_reports_version_b_id_versions_id_fk" FOREIGN KEY ("version_b_id") REFERENCES "public"."versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "held_out_runs" ADD CONSTRAINT "held_out_runs_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "held_out_runs" ADD CONSTRAINT "held_out_runs_version_id_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "held_out_runs" ADD CONSTRAINT "held_out_runs_compare_report_id_compare_reports_id_fk" FOREIGN KEY ("compare_report_id") REFERENCES "public"."compare_reports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "human_labels" ADD CONSTRAINT "human_labels_attempt_id_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "judge_checks" ADD CONSTRAINT "judge_checks_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_cases" ADD CONSTRAINT "test_cases_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "versions" ADD CONSTRAINT "versions_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "api_keys_owner_id_idx" ON "api_keys" USING btree ("owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "api_keys_lookup_hash_idx" ON "api_keys" USING btree ("key_lookup_hash");--> statement-breakpoint
CREATE INDEX "attempts_version_case_run_idx" ON "attempts" USING btree ("version_id","test_case_id","run_number");--> statement-breakpoint
CREATE INDEX "attempts_version_created_idx" ON "attempts" USING btree ("version_id","created_at");--> statement-breakpoint
CREATE INDEX "compare_reports_prompt_id_idx" ON "compare_reports" USING btree ("prompt_id");--> statement-breakpoint
CREATE INDEX "held_out_runs_prompt_id_idx" ON "held_out_runs" USING btree ("prompt_id");--> statement-breakpoint
CREATE UNIQUE INDEX "human_labels_attempt_unique" ON "human_labels" USING btree ("attempt_id");--> statement-breakpoint
CREATE INDEX "judge_checks_prompt_id_idx" ON "judge_checks" USING btree ("prompt_id");--> statement-breakpoint
CREATE INDEX "prompts_owner_id_idx" ON "prompts" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "prompts_is_public_idx" ON "prompts" USING btree ("is_public");--> statement-breakpoint
CREATE UNIQUE INDEX "prompts_owner_name_unique" ON "prompts" USING btree ("owner_id","name");--> statement-breakpoint
CREATE INDEX "test_cases_prompt_id_idx" ON "test_cases" USING btree ("prompt_id");--> statement-breakpoint
CREATE INDEX "test_cases_prompt_split_idx" ON "test_cases" USING btree ("prompt_id","split");--> statement-breakpoint
CREATE INDEX "versions_prompt_id_idx" ON "versions" USING btree ("prompt_id");--> statement-breakpoint
CREATE UNIQUE INDEX "versions_prompt_version_unique" ON "versions" USING btree ("prompt_id","version_number");