// Reads again the businesses of the connected Google account, then the reviews and statistics of the main one,
// for the shop itself or for the Super Admin (who gets the state only).
import { locations } from "../_shared/google-oauth.ts";
import { serve } from "../_shared/google-serve.ts";

serve(locations);
