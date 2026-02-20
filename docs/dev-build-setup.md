# Development Build Setup (for Stripe native modules)

Since `@stripe/stripe-react-native` includes native modules (like OnrampSdk), you need a **development build** instead of Expo Go.

## Option 1: EAS Build (Cloud - Easiest)

**No Android Studio needed.** Build in the cloud and install on your device.

### 1. Install EAS CLI

```bash
npm install -g eas-cli
```

### 2. Login

```bash
eas login
```

### 3. Configure EAS

```bash
eas build:configure
```

### 4. Build development build for Android

```bash
eas build --profile development --platform android
```

This uploads your code, builds in the cloud, and gives you a download link. Install the `.apk` on your Android device (enable "Install from unknown sources" if needed).

### 5. Run the dev server

After installing the build:

```bash
npx expo start --dev-client
```

Then open the app on your device and it will connect to the dev server.

---

## Option 2: Local Android Build (Requires Android Studio)

If you want to build locally:

### 1. Install Android Studio

Download from https://developer.android.com/studio

### 2. Install Android SDK

- Open Android Studio → **More Actions** → **SDK Manager**
- Install **Android SDK Platform** (API 33 or 34 recommended)
- Install **Android SDK Build-Tools**
- Install **Android SDK Command-line Tools**

### 3. Set ANDROID_HOME

In PowerShell (or add to system env vars):

```powershell
$env:ANDROID_HOME = "C:\Users\Ulofe\AppData\Local\Android\Sdk"
```

Or set permanently:
- Windows → **Edit environment variables** → Add `ANDROID_HOME` = `C:\Users\Ulofe\AppData\Local\Android\Sdk`
- Add to PATH: `%ANDROID_HOME%\platform-tools` (for `adb`)

### 4. Run prebuild and build

```bash
npx expo prebuild
npx expo run:android
```

---

## Option 3: iOS (Mac only)

If you have a Mac:

```bash
npx expo prebuild
npx expo run:ios
```

---

## Quick Test (EAS Build)

For fastest setup, use **Option 1 (EAS Build)**:

```bash
npm install -g eas-cli
eas login
eas build:configure
eas build --profile development --platform android
```

Then install the `.apk` on your device and run `npx expo start --dev-client`.
