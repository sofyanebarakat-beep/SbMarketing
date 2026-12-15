// State of a shop's Google connection, or of the platform configuration for the Super Admin.
import { status } from "../_shared/google-oauth.ts";
import { serve } from "../_shared/google-serve.ts";

serve(status);
