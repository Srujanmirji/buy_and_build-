-- The client's updated Sheet1 lists 31 construction contractors. Each one the
-- onboarding form offers needs a category to register under (see the web test
-- onboarding-catalogue.test.ts). Elevator, garden and fabrication contractors
-- reuse the existing elevators, landscapers and fabrication categories.
-- Additive and safe to re-run.
INSERT INTO trades.service_categories (slug, name, group_name, is_active) VALUES
  ('civil_works_contractors', 'Civil Contractors', 'Construction Contractors', true),
  ('drainage_contractors', 'Drainage Contractors', 'Construction Contractors', true),
  ('fire_fighting_contractors', 'Fire Fighting Contractors', 'Construction Contractors', true),
  ('pipeline_contractors', 'Pipeline Contractors', 'Construction Contractors', true),
  ('road_construction_contractors', 'Road Construction Contractors', 'Construction Contractors', true),
  ('swimming_pool_construction_contractors', 'Swimming Pool Construction Contractors', 'Construction Contractors', true),
  ('wallpaper_contractors', 'Wallpaper Contractors', 'Construction Contractors', true)
ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
-- Sheet1 renamed these rows; the slugs stay so saved listings keep their category.
UPDATE trades.service_categories AS c
SET name = v.name
FROM (VALUES
  ('borewell_contractors', 'Borewell & Drilling Contractors'),
  ('curtain_and_matting_contractors', 'Carpet, Curtain & Matting Contractors'),
  ('anti_termite_contractors', 'Anti-Termite Contractors'),
  ('passage_pavour_contractors', 'Passage Paving Contractors'),
  ('wall_compound_and_fencing_contractor', 'Compound Wall & Fencing Contractors')
) AS v (slug, name)
WHERE c.slug = v.slug;
--> statement-breakpoint
-- A request-a-quote service for each new category, as 0055 did, so a new
-- professional can add packages in the workspace.
INSERT INTO trades.service_definitions (id, category, name, mode, niche, description, is_active)
SELECT c.slug, c.slug, c.name, 'quote', 'project',
  'Describe the site, scope and timing, then agree the work and direct payment with your provider.', true
FROM trades.service_categories c
WHERE c.slug IN ('civil_works_contractors', 'drainage_contractors', 'fire_fighting_contractors', 'pipeline_contractors', 'road_construction_contractors', 'swimming_pool_construction_contractors', 'wallpaper_contractors', 'elevators', 'landscapers')
  AND NOT EXISTS (SELECT 1 FROM trades.service_definitions d WHERE d.category = c.slug)
ON CONFLICT (id) DO NOTHING;
