// Ends the access at Google and deletes the connection, its data and its token.
import { disconnect } from "../_shared/google-oauth.ts";
import { serve } from "../_shared/google-serve.ts";

serve(disconnect);
