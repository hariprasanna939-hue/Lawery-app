# AdvocateCaseHub Mobile (React Native / Expo)

Production-grade cross-platform Android and iOS mobile application for AdvocateCaseHub legal workspace.

---

## 1. Tech Stack Overview

- **Framework:** React Native & Expo (SDK 58)
- **Language:** TypeScript with strict mode
- **Routing & Navigation:** Expo Router (File-based routing with native bottom tabs and modals)
- **Server State Management:** TanStack Query (`@tanstack/react-query` v5)
- **Forms & Validation:** React Hook Form + Zod
- **Local Storage & Session:** Expo SecureStore (encrypted keychain storage)
- **Icons:** `lucide-react-native` with `react-native-svg`
- **Backend Services:** Firebase App & Cloud Firestore

---

## 2. Directory Structure

```
advocatecasehub-mobile/
├── app/                              # Expo Router file-based route definitions
│   ├── _layout.tsx                   # Root application providers & stack
│   ├── index.tsx                     # Auth gate redirect entrypoint
│   ├── (auth)/
│   │   ├── _layout.tsx               # Auth stack layout
│   │   └── login.tsx                 # Advocate login & OAuth screen
│   └── (app)/
│       ├── _layout.tsx               # Workspace stack layout (modals & screens)
│       ├── (tabs)/
│       │   ├── _layout.tsx           # 5-Tab persistent bottom navigation
│       │   ├── index.tsx             # Tab 1: Dashboard
│       │   ├── cases.tsx             # Tab 2: Cases list & search
│       │   ├── clients.tsx           # Tab 3: Clients directory
│       │   ├── calendar.tsx          # Tab 4: Court calendar & prep checklist
│       │   └── profile.tsx           # Tab 5: Profile & workspace preferences
│       ├── cases/
│       │   ├── new.tsx               # 3-step Case Creation Wizard (Modal)
│       │   └── [caseId].tsx          # Case detail dossier
│       ├── clients/
│       │   ├── new.tsx               # New Client form (Modal)
│       │   └── [clientId].tsx        # Client profile & communications
│       ├── cause-list.tsx            # Daily cause list automation & court filter
│       ├── documents.tsx             # Legal repository & file manager
│       ├── notifications.tsx         # Practice alerts & hearing reminders
│       └── settings.tsx              # Account, notifications & security settings
│
├── src/
│   ├── components/
│   │   ├── ui/                       # Shared UI kit (Button, Input, AppCard, StatusBadge, etc.)
│   │   ├── layout/                   # AppHeader, ScreenContainer, ErrorBoundary
│   │   ├── cases/                    # Case components
│   │   ├── clients/                  # Client components
│   │   ├── calendar/                 # Calendar components
│   │   └── documents/                # Document components
│   ├── features/                     # Feature domain modules
│   ├── services/                     # Firebase, queryClient, auth & entity services
│   ├── store/                        # AuthContext & session management
│   ├── schemas/                      # Zod validation schemas
│   ├── types/                        # TypeScript domain interfaces
│   └── theme/                        # Color tokens, typography, spacing, radii
│
├── assets/                           # Adaptive icons, splash screen, favicon
├── tests/                            # Jest unit & component tests
├── app.config.ts                     # Dynamic Expo configuration
├── eas.json                          # EAS Build & Submit deployment profiles
├── package.json
├── tsconfig.json
└── .env.example
```

---

## 3. Installation & Getting Started

### Prerequisites
- Node.js >= 18 (Node 20+ recommended)
- npm or yarn
- Expo Go app on iOS/Android or an iOS Simulator / Android Emulator

### Installation
```bash
cd advocatecasehub-mobile
npm install
```

### Environment Configuration
Copy the sample environment file and provide your project variables:
```bash
cp .env.example .env
```

### Starting the Development Server
```bash
# Start Metro bundler
npm run start

# Run on iOS Simulator
npm run ios

# Run on Android Emulator / Device
npm run android

# Run on Web for testing
npm run web
```

---

## 4. Verification & Testing Commands

```bash
# TypeScript verification (strict mode)
npm run typecheck

# ESLint linting
npm run lint

# Jest Unit & Component Tests
npm run test
```

---

## 5. Deployment with EAS

```bash
# Install EAS CLI
npm install -g eas-cli

# Log in to Expo
eas login

# Build Android APK / Bundle
eas build --platform android --profile preview

# Build iOS IPA / Simulator
eas build --platform ios --profile preview
```
