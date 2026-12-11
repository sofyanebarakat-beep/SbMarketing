-- Stamp icons for every kind of local business (butcher, bakery, beauty, barber…).
-- The card editor shows 5 of them and a search; the card renderer (card-view.js) holds the same list.
do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('public._loyalty_clean_design(jsonb)'::regprocedure) into v_def;
  v_new := replace(v_def,
    $q$'stamp_icon' and v #>> '{}' in ('check','star','heart','coffee','scissors','utensils','paw','flower','smile','bag'))$q$,
    $q$'stamp_icon' and v #>> '{}' in ('star','check','heart','smile','coffee','utensils','scissors','bag','flower','paw','meat','drumstick','knife','fish','bread','croissant','cake','cupcake','donut','cookie','icecream','pizza','burger','sandwich','chef','cheese','apple','carrot','leaf','wine','beer','cocktail','tea','basket','comb','razor','mustache','lipstick','nail','brush','eye','mirror','perfume','lotus','drop','sparkles','tooth','glasses','pill','dumbbell','yoga','bike','car','wrench','key','shirt','shoe','gem','washer','book','music','camera','phone','gamepad','bone','plant','home','baby','palette','ticket','truck','bolt','sun'))$q$);
  if v_new = v_def then raise exception 'stamp_icon list not found in _loyalty_clean_design'; end if;
  execute v_new;
end $$;
