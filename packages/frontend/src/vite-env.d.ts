/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MOCK_BACKEND?: string;
  readonly VITE_API_ORIGIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
