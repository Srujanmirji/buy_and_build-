/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_TITLE?: string;
  readonly VITE_GOOGLE_MAPS_API_KEY?: string;
  readonly VITE_MSG91_TOKEN_AUTH?: string;
  readonly VITE_MSG91_WIDGET_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
