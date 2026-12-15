// Reads again the businesses of the connected Google account, for the shop itself or for the Super Admin.
import { locations } from "../_shared/google-oauth.ts";
import { serve } from "../_shared/google-serve.ts";

serve(locations);
