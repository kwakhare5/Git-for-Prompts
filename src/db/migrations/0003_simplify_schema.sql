UPDATE "versions"
SET "bundle" = jsonb_build_object(
  'systemPrompt', NULL,
  'userTemplate', "content",
  'modelConfig', jsonb_build_object(
    'provider', 'groq',
    'model', 'openai/gpt-oss-20b',
    'temperature', 0.7
  )
)
WHERE "bundle" IS NULL;
--> statement-breakpoint
ALTER TABLE "versions" ALTER COLUMN "bundle" SET NOT NULL;
--> statement-breakpoint
DROP INDEX IF EXISTS "prompts_is_public_idx";
--> statement-breakpoint
ALTER TABLE "prompts" DROP COLUMN IF EXISTS "is_public";
--> statement-breakpoint
ALTER TABLE "versions" DROP COLUMN IF EXISTS "content", DROP COLUMN IF EXISTS "variables";
--> statement-breakpoint
ALTER TABLE "judge_checks" DROP COLUMN IF EXISTS "repeat_flip_rate";
