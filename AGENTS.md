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

## teo — convenções do projeto

- leia `README.md` (visão, estrutura e regras financeiras) antes de mudar algo.
- toda comunicação visível ao usuário é em **letras minúsculas**, tom humano, sem cobrança.
- dinheiro em **centavos inteiros** (`Cents`); datas como `aaaa-mm-dd` (`ISODate`). nunca use `Date` para guardar datas financeiras.
- regras de negócio ficam em `src/domain/` (sem react) e precisam de teste em `src/domain/__tests__/`.
- telas não acessam armazenamento direto: usam `useData()` (`src/data/DataProvider.tsx`).
- use os componentes de `src/components` e os tokens de `src/theme`; não crie cores soltas.
- ícones: importe de `src/components/icons.ts` (um a um), nunca direto de `lucide-react-native`, que puxa a biblioteca inteira para o site. ícone novo = uma linha nesse arquivo.
- o comando `npx expo install` precisa de `EXPO_OFFLINE=1` em ambientes sem acesso à api do expo.
- antes de concluir: `npm test`, `npx tsc --noEmit` e `npx expo lint`.
- passo a passo (tour de primeiro uso): roteiros em `src/content/tours.ts`; as partes destacadas são marcadas na tela com `<TourTarget id="...">`. ao criar ou mudar uma funcionalidade (correções não), atualize o roteiro da tela correspondente. ao terminar uma criação/atualização, pergunte ao vinícius se ele quer que o passo a passo seja atualizado já ou depois que ele testar e finalizar.
