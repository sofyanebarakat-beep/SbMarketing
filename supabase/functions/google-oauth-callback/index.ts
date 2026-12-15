// Receives Google's answer from stamup.app/loyalty/google/callback/ and saves the connection.
import { callback } from "../_shared/google-oauth.ts";
import { serve } from "../_shared/google-serve.ts";

serve(callback);
