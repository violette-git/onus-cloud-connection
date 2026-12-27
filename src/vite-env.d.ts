/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
  readonly VITE_RADIO_STREAM_URL?: string;
  /** Tests only: addresses, comma between, where Google answers ONUS directly (OWN_GOOGLE_ORIGINS when unset). */
  readonly VITE_OWN_GOOGLE_ORIGINS?: string;
  /** The ONUS Android app on Google Play. Leave unset until it is published. */
  readonly VITE_PLAY_STORE_URL?: string;
  /** Optional release label sent with site errors (log_client_error); 'web' when unset. */
  readonly VITE_RELEASE?: string;
  /** "1" builds the admin console with demo data (private preview only). */
  readonly VITE_ADMIN_DEMO?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
