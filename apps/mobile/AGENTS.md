# SaveIt.now mobile

Use pnpm, Expo Router, NativeWind v4, shared Better Auth email OTP and Convex (`@convex/_generated/api`). Install pods from `ios/` on macOS. Use `pnpm start`, `pnpm ios` or `pnpm android`. Check `pnpm lint` and `npx tsc --noEmit`.

## Design

Reuse `src/components/ui/` with `cn()` and CVA. Theme tokens live in `global.css`, `tailwind.config.js` and `src/lib/theme.ts`. Keep marketing, onboarding, authentication, paywall and goodbye fixed-dark. The signed-in app follows system or selected theme.

- Tokens: `bg-dusk`, `bg-dusk-card`, `bg-dusk-raised`, `text-dusk-fg`, `text-dusk-muted`, `text-dusk-cream`, `text-dusk-peach`, `bg-dusk-primary`, `text-dusk-primary-fg`, `text-dusk-destructive` (tailwind.config.js); raw values in `duskColors` (`src/lib/theme.ts`) for icon/spinner props. Borders: `border-white/10`.
- Display type: Instrument Serif via `font-serif` / `font-serif-italic`; accent words are italic serif in `text-dusk-primary` (never gradient text).
- Primitives in `src/components/dusk/`: `DuskButton` (variants primary/white/glass/ghost), `DuskScene` (scenic webp + gradient scrim card), `DuskWordmark`.
- Imagery: optimized landing photos in `assets/images/landing/` (`home.webp`, `lake.webp`, `portal-arch.webp`).
- These screens set `<StatusBar style="light" />`.
### Conventions

- **Colors**: ALWAYS use semantic token classes (`bg-background`, `text-foreground`, `text-muted-foreground`, `bg-secondary`, `border-border`, `bg-card`, `text-destructive`). Never hardcode hex colors in classNames — they break dark mode. (Dusk surfaces use the fixed `dusk-*` tokens above instead.)
- **Typography**: DM Sans via `font-sans`, `font-sans-medium`, `font-sans-semibold`, `font-sans-bold`.
- **Radius**: `rounded-full` for buttons/pills, `rounded-2xl` for cards/list items, `rounded-xl` for inputs/icon containers.
- **Screen padding**: `px-4` (16px, iOS HIG layout margin) for all content surfaces; `px-6` only on centered hero surfaces (onboarding, sign-in, status screens). Safe areas via `useSafeAreaInsets()` (never `SafeAreaView`); top: `insets.top + 8`.
- **Page titles**: `<Text variant="title">` (28px DM Sans bold), rendered in-screen (tab headers are hidden).
- **Section labels**: `<Text variant="section-label">` (13px uppercase tracking-wider muted).
- **Press feedback**: `active:opacity-70/80/90` on Pressable.
- **Icons**: `@expo/vector-icons` Ionicons; pass raw colors from `useThemeColors()`.
- **Dark mode**: automatic via CSS variables + `prefers-color-scheme`; manual toggle uses nativewind's `useColorScheme().toggleColorScheme()` (exposed via `useAppTheme()` from `app/_layout.tsx`).
## Troubleshooting

- **Metro cache**: Clear with `npx expo start --clear`
- **iOS pods**: Delete `ios/Pods` and run `pod install`
- **Android**: Clean with `cd android && ./gradlew clean`
