ALTER TABLE "estate"."listings" DROP CONSTRAINT "listings_pg_shape_check";--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_pg_shape_check" CHECK (case when "estate"."listings"."property_type"::text = 'pg'
        then "estate"."listings"."purpose" = 'rent' and jsonb_array_length("estate"."listings"."pg_room_options") <= 6
          and ("estate"."listings"."status" = 'draft' or ("estate"."listings"."pg_for" is not null and jsonb_array_length("estate"."listings"."pg_room_options") >= 1))
        else "estate"."listings"."pg_for" is null and jsonb_array_length("estate"."listings"."pg_room_options") = 0 end);