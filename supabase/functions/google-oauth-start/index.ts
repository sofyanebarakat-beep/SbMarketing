// Gives a signed-in shop the address of Google's authorization page.
import { start } from "../_shared/google-oauth.ts";
import { serve } from "../_shared/google-serve.ts";

serve(start);
