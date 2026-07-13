/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_INSFORGE_PROJECT_URL: string;
  readonly VITE_INSFORGE_ANON_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
