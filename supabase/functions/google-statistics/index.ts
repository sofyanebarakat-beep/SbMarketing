// Daily statistics of the shop's main business over 18 months, read live from Google and never saved.
import { statistics } from "../_shared/google-oauth.ts";
import { serve } from "../_shared/google-serve.ts";

serve(statistics);
