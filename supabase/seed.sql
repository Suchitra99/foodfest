-- =============================================================================
-- Demo Seed Script (Bengaluru area coordinates, realistic FSSAI demo data)
-- =============================================================================
-- HOW TO RUN:
--   Option A (Recommended for Supabase Hosted Free Tier):
--     Wait for Phase 2's `scripts/seed.ts`, which creates real Auth users via
--     `supabase.auth.admin.createUser()` (avoiding GoTrue schema differences),
--     then populates the sample records below.
--
--   Option B (SQL Editor testing):
--     1. Manually create these demo users in Supabase Auth -> Users (auto-confirm):
--          admin@foodfest.demo         (role: admin)       -- set role via SQL below
--          household@foodfest.demo     (role: donor, household)
--          restaurant@foodfest.demo    (role: donor, restaurant)
--          ngo@foodfest.demo           (role: recipient, ngo)
--          orphanage@foodfest.demo     (role: recipient, orphanage)
--          pending-ngo@foodfest.demo   (role: recipient, ngo — stays pending)
--          agent@foodfest.demo         (role: delivery_agent)
--          processor@foodfest.demo     (role: waste_processor)
--     2. Run this script in the SQL Editor. It safely looks up existing users
--        by email and skips any user that hasn't been created yet.
-- =============================================================================

do $$
declare
  v_admin uuid;
  v_household uuid;
  v_restaurant uuid;
  v_ngo uuid;
  v_orphanage uuid;
  v_pending_ngo uuid;
  v_agent uuid;
  v_processor uuid;
  v_inv_cooked uuid;
  v_inv_bread uuid;
  v_inv_spoiled uuid;
  v_don_listed uuid;
  v_don_confirmed uuid;
  v_waste_id uuid;
begin
  select id into v_admin       from auth.users where email = 'admin@foodfest.demo';
  select id into v_household   from auth.users where email = 'household@foodfest.demo';
  select id into v_restaurant  from auth.users where email = 'restaurant@foodfest.demo';
  select id into v_ngo         from auth.users where email = 'ngo@foodfest.demo';
  select id into v_orphanage   from auth.users where email = 'orphanage@foodfest.demo';
  select id into v_pending_ngo from auth.users where email = 'pending-ngo@foodfest.demo';
  select id into v_agent       from auth.users where email = 'agent@foodfest.demo';
  select id into v_processor   from auth.users where email = 'processor@foodfest.demo';

  if v_restaurant is null or v_ngo is null or v_admin is null then
    raise notice 'Skipping seed: create demo auth users first (see header instructions or run Phase 2 scripts/seed.ts).';
    return;
  end if;

  -- 1. Update profiles & approval states
  update public.profiles set
    role = 'admin', display_name = 'System Admin', approval_status = 'approved',
    city = 'Bengaluru', area_label = 'MG Road'
  where id = v_admin;

  if v_household is not null then
    update public.profiles set
      role = 'donor', donor_type = 'household', display_name = 'Asha Nair',
      approval_status = 'approved', city = 'Bengaluru', area_label = 'Indiranagar',
      approx_location = st_setsrid(st_makepoint(77.6412, 12.9719), 4326)::geography
    where id = v_household;

    insert into public.profile_private_contacts (user_id, phone, full_address, exact_location)
    values (v_household, '+91-9845000001', '12, 100 Feet Road, Indiranagar, Bengaluru 560038',
            st_setsrid(st_makepoint(77.6412, 12.9719), 4326)::geography)
    on conflict (user_id) do nothing;
  end if;

  update public.profiles set
    role = 'donor', donor_type = 'restaurant', display_name = 'Chef Vikram',
    org_name = 'Spice Garden Bistro', fssai_license_no = 'DEMO-FSSAI-11223344',
    approval_status = 'approved', approved_by = v_admin, approved_at = now(),
    city = 'Bengaluru', area_label = 'Koramangala',
    approx_location = st_setsrid(st_makepoint(77.6245, 12.9352), 4326)::geography
  where id = v_restaurant;

  insert into public.profile_private_contacts (user_id, phone, full_address, exact_location)
  values (v_restaurant, '+91-9845000002', '45, 80 Feet Road, 4th Block, Koramangala, Bengaluru 560034',
          st_setsrid(st_makepoint(77.6245, 12.9352), 4326)::geography)
  on conflict (user_id) do nothing;

  update public.profiles set
    role = 'recipient', recipient_type = 'ngo', display_name = 'Meera Rao',
    org_name = 'Hope Meals Foundation', registration_no = 'DEMO-NGO-2026-01',
    approval_status = 'approved', approved_by = v_admin, approved_at = now(),
    city = 'Bengaluru', area_label = 'Jayanagar',
    approx_location = st_setsrid(st_makepoint(77.5838, 12.9250), 4326)::geography
  where id = v_ngo;

  insert into public.profile_private_contacts (user_id, phone, full_address, exact_location)
  values (v_ngo, '+91-9845000003', '88, 11th Main, 4th Block, Jayanagar, Bengaluru 560011',
          st_setsrid(st_makepoint(77.5838, 12.9250), 4326)::geography)
  on conflict (user_id) do nothing;

  if v_orphanage is not null then
    update public.profiles set
      role = 'recipient', recipient_type = 'orphanage', display_name = 'Sister Kavitha',
      org_name = 'Little Stars Home', registration_no = 'DEMO-ORP-2026-02',
      approval_status = 'approved', approved_by = v_admin, approved_at = now(),
      city = 'Bengaluru', area_label = 'HSR Layout',
      approx_location = st_setsrid(st_makepoint(77.6446, 12.9121), 4326)::geography
    where id = v_orphanage;
  end if;

  if v_pending_ngo is not null then
    update public.profiles set
      role = 'recipient', recipient_type = 'ngo', display_name = 'Rohan Kulkarni',
      org_name = 'City Care Trust', registration_no = 'DEMO-NGO-PEND-03',
      approval_status = 'pending', city = 'Bengaluru', area_label = 'Whitefield'
    where id = v_pending_ngo;
  end if;

  if v_agent is not null then
    update public.profiles set
      role = 'delivery_agent', display_name = 'Karthik S', vehicle_type = 'Insulated E-Bike',
      approval_status = 'approved', approved_by = v_admin, approved_at = now(),
      city = 'Bengaluru', area_label = 'BTM Layout'
    where id = v_agent;
  end if;

  if v_processor is not null then
    update public.profiles set
      role = 'waste_processor', display_name = 'Anil Kumar',
      org_name = 'GreenCycle Biogas Unit', registration_no = 'DEMO-WASTE-2026-01',
      approval_status = 'approved', approved_by = v_admin, approved_at = now(),
      city = 'Bengaluru', area_label = 'Bommanahalli'
    where id = v_processor;
  end if;

  -- 2. Sample Inventory Items (fresh, expiring in 3d, 1d, cooked 3h, expired)
  insert into public.inventory_items (
    owner_id, name, category, diet_type, quantity, unit, estimated_weight_kg,
    storage_condition, is_sealed_packaged, has_original_label, date_type,
    prepared_at, safe_until, expiry_at, storage_temp_c, status, notes
  )
  values (
    v_restaurant, 'Vegetable Pulao & Raita (Tray)', 'cooked_meal', 'veg',
    25, 'meals', 8.5, 'hot_held', false, false, 'safe_until',
    now() - interval '30 minutes', now() + interval '3 hours 30 minutes',
    now() + interval '3 hours 30 minutes', 63.5, 'reserved_for_donation',
    'Freshly prepared buffet surplus kept above 60 C.'
  )
  returning id into v_inv_cooked;

  if v_household is not null then
    insert into public.inventory_items (
      owner_id, name, category, diet_type, quantity, unit, estimated_weight_kg,
      storage_condition, is_sealed_packaged, has_original_label, date_type,
      expiry_date, expiry_at, batch_number, status
    )
    values
      (v_household, 'Whole Wheat Bread Loaves', 'bakery', 'veg',
       3, 'packs', 1.2, 'ambient', true, true, 'best_before',
       current_date + 2, now() + interval '2 days', 'BW-2026-11', 'available'),
      (v_household, 'Toned Milk Cartons (1L)', 'dairy', 'veg',
       4, 'l', 4.0, 'refrigerated', true, true, 'use_by',
       current_date + 1, now() + interval '1 day', 'TM-8821', 'available'),
      (v_household, 'Basmati Rice Sealed Bag', 'grains_pulses', 'vegan',
       1, 'packs', 5.0, 'ambient', true, true, 'best_before',
       current_date + 60, now() + interval '60 days', 'BR-0092', 'available');
  end if;

  insert into public.inventory_items (
    owner_id, name, category, diet_type, quantity, unit, estimated_weight_kg,
    storage_condition, is_sealed_packaged, has_original_label, date_type,
    expiry_date, expiry_at, status, notes
  )
  values (
    v_restaurant, 'Overripe Tomatoes Crate', 'fruits_vegetables', 'vegan',
    6, 'kg', 6.0, 'ambient', false, false, 'use_by',
    current_date - 1, now() - interval '1 day', 'sent_to_waste',
    'Bruised & spoiled — blocked from donation, routed to biogas unit.'
  )
  returning id into v_inv_spoiled;

  -- 3. Active Donation Listing (Spice Garden Bistro — open for nearby claim)
  insert into public.donation_listings (
    inventory_item_id, donor_id, title, description, category, diet_type,
    quantity, unit, estimated_weight_kg, storage_condition, is_sealed_packaged,
    has_original_label, date_type, prepared_at, expiry_at, handover_temp_c,
    photo_path, pickup_window_start, pickup_window_end, pickup_area_label,
    pickup_location, status, safety_checklist_confirmed, safety_checklist_json
  )
  values (
    v_inv_cooked, v_restaurant, '25 Veg Pulao Meals (Hot-Held)',
    'Clean stainless food-grade containers. Bring insulated carrier if possible.',
    'cooked_meal', 'veg', 25, 'meals', 8.5, 'hot_held', false, false,
    'safe_until', now() - interval '30 minutes', now() + interval '3 hours 30 minutes',
    63.5, 'demo/pulao.jpg', now(), now() + interval '2 hours 30 minutes',
    'Koramangala, Bengaluru',
    st_setsrid(st_makepoint(77.6245, 12.9352), 4326)::geography,
    'listed', true,
    '{"no_spoilage": true, "hygienic_packaging": true, "temp_maintained": true, "accurate_time": true}'::jsonb
  )
  returning id into v_don_listed;

  insert into public.donation_private_details (
    donation_id, exact_address, landmark, contact_phone, pickup_instructions
  )
  values (
    v_don_listed, '45, 80 Feet Road, 4th Block, Koramangala, Bengaluru 560034',
    'Opposite Indoor Stadium', '+91-9845000002', 'Ask at the rear kitchen gate.'
  );

  -- 4. Completed Historical Donation (so Admin analytics show kg saved > 0)
  if v_agent is not null then
    insert into public.donation_listings (
      donor_id, title, description, category, diet_type,
      quantity, unit, estimated_weight_kg, storage_condition, is_sealed_packaged,
      has_original_label, date_type, expiry_at, handover_temp_c,
      photo_path, pickup_window_start, pickup_window_end, pickup_area_label,
      pickup_location, status, claimed_by, claimed_at, assigned_agent_id,
      assigned_at, picked_up_at, delivered_at, confirmed_at,
      safety_checklist_confirmed, safety_checklist_json
    )
    values (
      v_restaurant, '18 Sealed Bakery Packs', 'Assorted whole wheat buns and loaves.',
      'bakery', 'veg', 18, 'packs', 7.2, 'ambient', true, true, 'best_before',
      now() + interval '2 days', 24.0, 'demo/bakery.jpg',
      now() - interval '6 hours', now() - interval '3 hours',
      'Koramangala, Bengaluru',
      st_setsrid(st_makepoint(77.6245, 12.9352), 4326)::geography,
      'confirmed', v_ngo, now() - interval '5 hours 30 minutes', v_agent,
      now() - interval '5 hours', now() - interval '4 hours 30 minutes',
      now() - interval '4 hours', now() - interval '3 hours 45 minutes',
      true, '{"no_spoilage": true, "seal_intact": true, "label_intact": true}'::jsonb
    )
    returning id into v_don_confirmed;
  end if;

  -- 5. Sample Waste Request (spoiled tomatoes routed to GreenCycle)
  if v_processor is not null then
    insert into public.waste_requests (
      inventory_item_id, requester_id, processor_id, title, waste_category,
      quantity, unit, estimated_weight_kg, description, pickup_window_start,
      pickup_window_end, pickup_area_label, pickup_location, status,
      accepted_at, collected_at, processed_at, processing_method
    )
    values (
      v_inv_spoiled, v_restaurant, v_processor, 'Spoiled Tomatoes Crate (6 kg)',
      'spoiled_produce', 6, 'kg', 6.0, 'Unsuitable for consumption; biodegradable.',
      now() - interval '1 day', now() - interval '20 hours',
      'Koramangala, Bengaluru',
      st_setsrid(st_makepoint(77.6245, 12.9352), 4326)::geography,
      'processed', now() - interval '23 hours', now() - interval '21 hours',
      now() - interval '18 hours', 'biogas'
    )
    returning id into v_waste_id;
  end if;

  -- 6. Generate initial expiry alerts so the bell shows live demo items
  perform public.generate_expiry_alerts();

  raise notice 'Seed completed successfully!';
end;
$$;
