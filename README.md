# Uptime-Sentry

Uptime monitoring that runs on your own Windows PC. A Java service does the checks and a desktop app
(Tauri and React) shows them. There is no account and no hosted back end.

[Project page](https://wladermisch.github.io/Uptime-Sentry/) · [Releases](https://github.com/wladermisch/Uptime-Sentry/releases)

![The Home board with six targets; one database target is down and listed first](docs/images/readme-home.png)

<sub>The app with local demo targets.</sub>

## What it does

- **Checks:** HTTP(S), ping, TCP port, DNS name and TLS certificate, each with its own timeout.
- **Alerts:** tray message, sound (your own WAV per target if you like), email through your SMTP
  server, webhooks, and a warning when responses get slow.
- **Reaction:** an optional command per target that runs when it goes down (Windows only).
- **History:** response times, outages with notes, maintenance windows.
- **Reports and status:** reports as PDF, Markdown or text, scheduled email reports, and a read-only
  status page for this PC or, if you switch it on, your local network.
- **Setup help:** profiles, network discovery (off by default), backup and restore.

## Install on Windows

Download the setup file from the
[latest release](https://github.com/wladermisch/Uptime-Sentry/releases/latest) and run it. The
installer brings its own Java runtime.

The released version can be older than the code on this branch.

## Run from source

You need Java 21, Maven and Node.js 22. The desktop window also needs Rust and the
[Tauri prerequisites](https://tauri.app/start/prerequisites/).

```sh
mvn package                  # builds and tests the service: target/uptimesentry.jar
cd desktop
npm ci
npm run tauri:dev            # desktop window; starts the service itself
```

Without Rust, run the two parts yourself and open <http://localhost:3000>:

```sh
java -jar target/uptimesentry.jar --api     # service on 127.0.0.1:8765
cd desktop && npm run dev                   # UI, in a second terminal
```

`java -jar target/uptimesentry.jar` without `--api` opens a text menu in the terminal.
The service writes its data files into the folder it is started from.

## How it is built

```
desktop/src        React UI (Material UI, TypeScript)
desktop/src-tauri  Tauri shell: starts and stops the Java service
src/main/java      checks, scheduling, alerts, storage, REST API (Javalin)
src/test/java      JUnit tests
desktop/tests      Vitest tests for figures, sync and backup logic
docs/              project page (GitHub Pages)
```

The UI talks to the service over HTTP on the loopback address. The service accepts requests only for
that address and refuses requests from other web pages. History and settings are stored in files next
to the service; the SMTP password goes to the operating system's credential store.

Tests: `mvn package` and `cd desktop && npm test`. The
[workflow](.github/workflows/build.yml) also lints the UI and compile-checks the shell on Windows.

## Limits

- Built for Windows. The service and UI also run elsewhere, but recovery commands do not, and the
  desktop app is not tried on macOS or Linux.
- Checks only run while the service runs. A PC that is off or asleep monitors nothing.
- All profiles that are being checked share one interval, the shortest among them.
- Closing the window hides it while the app keeps running. There is currently no menu to bring the
  window back or to quit; use Task Manager to end it.
- Recovery commands run with your user's rights. Treat imported backups like scripts.

## Authorship

The Java service was written by hand, and Claude was used for the dashboard overhaul. Later
fixes, tests and documentation were also made with Claude.
