CREATE INDEX IF NOT EXISTS "courses_storefront_search_idx" ON "courses" USING GIN (
  to_tsvector('simple',
    coalesce("courseName", '') || ' ' || coalesce("courseCode", '') || ' ' ||
    coalesce("description", '') || ' ' || coalesce("category", '') || ' ' || coalesce("tags", '')
  )
);
