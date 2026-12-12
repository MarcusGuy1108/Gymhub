This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## GymHub project notes

- `src/lib/` holds pure logic (no React): the data model (`types.ts`), logging rules (`workout.ts`), the offline phrase parser (`parser.ts`), stats and suggestions. Keep it pure so `npm test` covers it.
- The Claude coach (`src/coach/claude.ts`) and the offline parser both emit `CoachAction`s, which `applyAction` applies. Add new loggable things there first, then expose them as a tool and/or parser rule.
- Food tracking: `src/lib/food.ts` holds the pure diary maths and the Open Food Facts parser; `src/store/barcode.ts` does the camera scan and network lookup. Diary entries copy a food's nutrition, so editing "My foods" never rewrites history.
- Keep `src/coach/prompt.ts` free of per-request data so the prompt cache stays warm; per-turn state goes in the `<app_state>` block built by `src/coach/context.ts`.
- `metro.config.js` resolves `@anthropic-ai/sdk` through its CommonJS build (its ESM build has circular imports that break under Metro). Don't remove it.
- Metro's file watcher can miss edits in some sandboxes; restart with `npx expo start --clear` (or use `npx expo export -p web`) if changes don't show up.
- Native extras: `src/widgets/` holds `'widget'`-directive components (expo-widgets). They run in an isolated runtime with no imports or module-level values. `src/store/widgets.ios.ts` drives them, and `widgets.ts` is the no-op for web and Android. `@expo/ui/swift-ui` crashes on web, so never import widget files from shared code.
- Siri lives in `app-intents/` (Swift, expo-app-intents inline modules). Intents dispatch `logToCoach`, and `src/store/siri.ts` sends the text to the coach.
- Apple Health: `src/lib/health.ts` is the pure mapping and `src/store/health.ts` calls HealthKit. It writes only new logs and skips bulk imports.
- Common foods come from `src/data/cofid.json` (CoFID 2021, OGL v3), with lookup in `src/lib/generic-foods.ts`. The `USUAL` map picks the everyday item when a word like "rice" matches dozens.
