-- M2: recipe content columns, ingredient densities, and a read-only recipe API.

-- ---------------------------------------------------------------- ingredients: unit conversion data
alter table marts.dim_ingredient
  add column if not exists density_g_per_ml numeric(6,3)
    check (density_g_per_ml is null or density_g_per_ml between 0.05 and 3),
  add column if not exists is_liquid boolean not null default false;

-- ---------------------------------------------------------------- recipes
alter table app.recipes
  add column if not exists diet_tags text[] not null default '{}'
    check (diet_tags <@ array['vegetarian','vegan','gluten-free','dairy-free']),
  add column if not exists allergens text[] not null default '{}'
    check (allergens <@ array['milk','egg','wheat','soy','peanut','tree-nut','fish','shellfish','sesame']),
  add column if not exists yt_video_id text
    check (yt_video_id is null or yt_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  add column if not exists updated_at timestamptz not null default now();

alter table app.recipe_steps
  add column if not exists timer_minutes numeric(5,1)
    check (timer_minutes is null or (timer_minutes > 0 and timer_minutes <= 480));
-- per-step start can be unknown even when the recipe has a video
alter table app.recipe_steps alter column yt_start_s drop not null;
alter table app.recipe_steps alter column yt_start_s drop default;

alter table app.recipe_ingredients
  add column if not exists display_unit text not null default 'g'
    check (display_unit in ('g','kg','oz','lb','ml','l','tsp','tbsp','cup','fl oz','each','clove','pinch','can')),
  add column if not exists note text check (note is null or length(note) <= 200),
  add column if not exists optional boolean not null default false,
  add column if not exists sort_order int not null default 0 check (sort_order >= 0);

-- ---------------------------------------------------------------- read API
-- Ingredient names and densities live in marts (not exposed). This function returns exactly the
-- fields a recipe page needs, so anon never gets direct access to marts.
create or replace function app.recipe_detail(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'slug', r.slug,
    'title', r.title,
    'description', r.description,
    'servings', r.servings,
    'prep_minutes', r.prep_minutes,
    'cook_minutes', r.cook_minutes,
    'diet_tags', r.diet_tags,
    'allergens', r.allergens,
    'yt_video_id', r.yt_video_id,
    'cuisine', jsonb_build_object('slug', c.slug, 'name', c.name),
    'ingredients', coalesce((
      select jsonb_agg(jsonb_build_object(
               'name', i.name,
               'qty_base', ri.qty_base,
               'base_unit', ri.base_unit,
               'display_unit', ri.display_unit,
               'density_g_per_ml', i.density_g_per_ml,
               'is_liquid', i.is_liquid,
               'note', ri.note,
               'optional', ri.optional)
             order by ri.sort_order)
      from app.recipe_ingredients ri
      join marts.dim_ingredient i on i.id = ri.ingredient_id
      where ri.recipe_id = r.id), '[]'::jsonb),
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object(
               'step_no', s.step_no,
               'body', s.body,
               'timer_minutes', s.timer_minutes,
               'photo_url', s.photo_url,
               'photo_alt', s.photo_alt,
               'yt_video_id', s.yt_video_id,
               'yt_start_s', s.yt_start_s)
             order by s.step_no)
      from app.recipe_steps s
      where s.recipe_id = r.id), '[]'::jsonb)
  )
  from app.recipes r
  join app.cuisines c on c.id = r.cuisine_id
  where r.slug = p_slug
    and length(p_slug) <= 100;
$$;

revoke all on function app.recipe_detail(text) from public;
grant execute on function app.recipe_detail(text) to anon, authenticated, service_role;
