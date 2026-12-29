# Desktop app

React and TypeScript UI (Vite, Material UI) in a Tauri shell. Overview and setup are in the
[main README](../README.md).

```sh
npm ci
npm run dev        # UI on http://localhost:3000, needs the Java service on port 8765
npm test           # Vitest
npm run lint
npm run build      # type check and production build into dist/
npm run tauri:dev  # desktop window, needs Rust
```
