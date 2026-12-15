// Checks with Google that the access still works: one shop, or all of them for the hourly job.
import { refresh } from "../_shared/google-oauth.ts";
import { serve } from "../_shared/google-serve.ts";

serve(refresh);
