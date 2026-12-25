# Budget Tracker

A private money tracker for one person: a website, with an Android app built around it.

- **Website:** React, Vite and TypeScript.
- **Login, records and photos:** Supabase, with row-level security so an account can reach only its own rows.
- **Android app:** the same website, wrapped with Capacitor.
- **Receipt reading:** a server function reads the photo, and nothing is saved until you check it and tap Save.

There is no public demo, because the app needs a sign-in and has no sign-up. The screenshots below use sample data. `CLAUDE.md` lists the commands for the website.

## Screenshots

### Home

![Home screen with the balance, spending by category and recent entries](docs/screenshots/home-1280.png)

*Sample data*

### Outlook

![Outlook screen with the projected balance, monthly table and lowest balance](docs/screenshots/outlook-1280.png)

*Sample data*

### Plans

![Plans screen with recurring and one-time items](docs/screenshots/plans-1280.png)

*Sample data*

### Check the receipt

![Check screen with a made-up receipt beside the fields read from it](docs/screenshots/receipt-check-1280.png)

*Sample data*

## Android app

The app holds its own copy of the built website, so **a change to the website reaches the phone only after you rebuild and reinstall the app**. Your records are not in the app. They stay in Supabase.

You need Android Studio 2026.1.4 or newer, Java 21 (`winget install --id EclipseAdoptium.Temurin.21.JDK --exact`), an Android 11 or newer phone for installing over Wi-Fi, and `.env.local` with the two settings named in `.env.example`. The build stops if either is missing.

Run every command below in PowerShell, in this folder. In a new PowerShell window, run these three lines first. They last until you close that window and do not change the computer's default Java:

```powershell
$env:JAVA_HOME = (Get-Item "C:\Program Files\Eclipse Adoptium\jdk-21*" | Select-Object -Last 1).FullName
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$adb = "$env:ANDROID_HOME\platform-tools\adb.exe"
```

### Rebuild and reinstall over Wi-Fi

1. Build the app:

   ```powershell
   npm run android:build
   ```

   Close browsers and Android Studio first if the computer is short of memory.

2. Connect the phone and this computer to the same Wi-Fi. On the phone, open **Settings > Developer options > Wireless debugging** and turn it on.
3. Connect, using the address under **IP address & Port** on that screen. The port changes often, so read it each time:

   ```powershell
   & $adb connect 192.168.1.23:41234
   ```

4. Install over the old version. You stay signed in:

   ```powershell
   & $adb install -r android\app\build\outputs\apk\debug\app-debug.apk
   ```

   If it says there is more than one device, run `& $adb disconnect`, then repeat step 3.

### Pair the phone (first time, or if connecting is refused)

1. On the phone, open **Settings > About phone** and tap **Build number** seven times. Names vary by phone.
2. Open **Settings > Developer options > Wireless debugging**, turn it on, and tap **Pair device with pairing code**.
3. Use the address shown in that pop-up, which is not the one on the main screen. Type the six-digit code when asked:

   ```powershell
   & $adb pair 192.168.1.23:37123
   ```

Pairing lets this computer install apps on the phone and look inside this one. Only pair on a Wi-Fi network you trust.

### Turn debugging off afterwards

1. On the computer: `& $adb disconnect`, then `& $adb kill-server`.
2. On the phone, turn off **Wireless debugging**, then **Developer options**. The app keeps working.
3. To make the phone forget this computer, open **Wireless debugging**, tap the computer's name and tap **Forget** before turning it off.

### Move to a release build later

The app is a debug build. It is signed with a key Android Studio keeps in `C:\Users\<you>\.android\debug.keystore`. Someone with your unlocked phone and debugging turned on could look inside a debug app. A release build prevents that, but needs a signing key that only you hold.

1. Run `npm run android:build`, then open the `android` folder in Android Studio.
2. Choose **Build > Generate Signed App Bundle or APK > APK**.
3. Tap **Create new**. Save the key file **outside this project** and choose your own password. Keep both in a safe place, such as a password manager. Never put them in git or a chat. Without them you cannot update the installed app.
4. Pick **release** and finish. Android Studio shows where it put the APK.
5. Uninstall the debug app first, because Android refuses an update signed with a different key. Then install the release APK with `& $adb install <path to the APK>` and sign in again.
6. Go through the whole app again. A release build removes unused code, so it can behave differently.

For each later release, raise `versionCode` in `android/app/build.gradle` by 1 and use the same key.
