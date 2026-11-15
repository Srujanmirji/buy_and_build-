-- Existing cleaning service IDs are reused by the directory. Only new trades are seeded here.
INSERT INTO trades.service_categories (slug, name, group_name, is_active) VALUES
  ('demolition', 'Demolition services', 'Civil Contractors', true),
  ('earthing_installation', 'Earthing installation', 'Electrical Services', true),
  ('earthing_testing', 'Earthing testing & maintenance', 'Electrical Services', true),
  ('chemical_earthing', 'Chemical earthing', 'Electrical Services', true),
  ('lightning_protection', 'Lightning protection installation', 'Electrical Services', true),
  ('excavator_services', 'Excavator / backhoe services', 'Construction Machinery & Equipment', true),
  ('earthmoving', 'Earthmoving & site levelling', 'Construction Machinery & Equipment', true),
  ('crane_services', 'Crane & lifting services', 'Construction Machinery & Equipment', true),
  ('concrete_equipment_hire', 'Concrete mixer & pump hire', 'Construction Machinery & Equipment', true),
  ('compactor_hire', 'Compactor & roller hire', 'Construction Machinery & Equipment', true),
  ('machinery_maintenance', 'Construction machinery repair & maintenance', 'Construction Machinery & Equipment', true)
ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO trades.service_definitions (id, category, name, mode, niche, description, is_active)
SELECT slug, slug, name, 'quote', 'project',
  'Describe the site, scope and timing, then agree the work and direct payment with your provider.', true
FROM trades.service_categories
WHERE slug IN ('demolition', 'earthing_installation', 'earthing_testing', 'chemical_earthing',
  'lightning_protection', 'excavator_services', 'earthmoving', 'crane_services',
  'concrete_equipment_hire', 'compactor_hire', 'machinery_maintenance')
ON CONFLICT (id) DO NOTHING;
