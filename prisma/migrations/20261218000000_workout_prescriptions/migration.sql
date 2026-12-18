-- AlterTable
ALTER TABLE "WorkoutPlan" ADD COLUMN "notes" TEXT;

-- AlterTable
ALTER TABLE "WorkoutLogEntry" ADD COLUMN "prescription" JSONB;

-- Plan exercises were bare names; they become objects so each can carry its own prescription
UPDATE "WorkoutPlan" SET "days" = (
  SELECT COALESCE(jsonb_agg(
    jsonb_set(d.value, '{exercises}', (
      SELECT COALESCE(jsonb_agg(
        CASE WHEN jsonb_typeof(e.value) = 'string' THEN jsonb_build_object('name', e.value) ELSE e.value END
        ORDER BY e.ord
      ), '[]'::jsonb)
      FROM jsonb_array_elements(d.value->'exercises') WITH ORDINALITY AS e(value, ord)
    ))
    ORDER BY d.ord
  ), '[]'::jsonb)
  FROM jsonb_array_elements("WorkoutPlan"."days") WITH ORDINALITY AS d(value, ord)
);
