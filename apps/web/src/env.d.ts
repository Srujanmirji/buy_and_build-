/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Hostname of the admin console, e.g. admin.buynbuild.in. Unset: it is at /admin. */
  readonly VITE_ADMIN_HOST?: string;
  readonly VITE_APP_TITLE?: string;
  /** The commit this build was made from, set by vite.config.ts. */
  readonly VITE_WEB_VERSION?: string;
  readonly VITE_GOOGLE_MAPS_API_KEY?: string;
  /** "true" shows example professionals in a production build's services directory. */
  readonly VITE_SHOW_EXAMPLE_PROVIDERS?: string;
  /** "true" turns the materials cart and checkout back on. Off: buyers send enquiries. */
  readonly VITE_MATERIALS_ORDERING?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
