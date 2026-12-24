# Bloop Commute mobile app

The rider app for Android and iPhone, built with Expo (React Native). It uses the API in `../backend` and the same Slate theme as the web app in `../app`.

## Run it on your phone

1. Start the backend first (see `../backend/README.md`). It must be running on port 8080.
2. In this folder:

   ```
   npm install
   npm start
   ```

3. Open **Expo Go** on your phone and scan the QR code. Phone and computer must be on the same Wi-Fi.

In development the app finds the API by itself: port 8080 on the computer running `npm start`. If the app says it can't reach Bloop, allow Node.js through the Windows firewall for private networks, or set the address in a `.env` file (see `.env.example`).

With the backend's default settings, the sign-in code appears in the app and payments are simulated.

## What's in it

| Folder | What |
|---|---|
| `src/app/` | One file per screen (Expo Router). `(tabs)/` holds Home, Rides, History and Account. |
| `src/components/ui.js` | Buttons, fields, cards, sheets, toast |
| `src/context/AppContext.js` | Session, rider data, the plan being set up |
| `src/lib/` | API calls, IST dates, money, plan helpers, colours |

Screens: intro, phone and code sign-in, profile, home and office, weekly times, plan and price, review and pay, rides by week, skip / undo / change evening time / extra ride, live ride with driver and PIN, chat, SOS, sharing, history, wallet, receipts, plan management, hybrid week picks, emergency contact, notifications, help, delete account.

## Before a public release

- **Payments:** only the backend's test provider and wallet payments work. Real UPI and cards need Razorpay's native SDK (`react-native-razorpay`), which also needs a development build instead of Expo Go.
- **Server address:** set `EXPO_PUBLIC_API_URL` to the live `https://` address before building. A release build without it can't connect.
- **Session token:** kept in AsyncStorage. Move it to `expo-secure-store`.
- **Push notifications and live car location:** the backend doesn't provide these yet. Ride alerts go by SMS.
- **SOS:** sends the ride, not the phone's location. Add `expo-location` to send it.
- **App icon:** a stand-in set in Poppins. The chosen logo uses Sora Bold.
- **Morning time for one day:** not in the API. Changing it for all rides works.
- **Legal text:** still the draft.
