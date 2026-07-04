# HKUST Archery Club App 🏹

A cross-platform mobile application built specifically for the HKUST Archery Club. It provides an intuitive scoring system designed for archers, a chronological discussion forum, real-time schedule syncing, and seamless attendance tracking. 

## Features ✨

- **Intuitive Score Pad (Offline-Supported):** A specialized UI featuring large, color-coded grid buttons (Gold, Red, Blue, Black, White, and Miss). Designed to be easily tapped while wearing finger tabs or release aids. Supports caching scores offline.
- **Smart Team Calendar:** Auto-generates regular Sunday (Undergrad) and Tuesday (All Member) practices. Includes a python-based backend scraper to sync official HKAA competitions directly into the schedule.
- **LIHKG-style Forum:** A localized club discussion board featuring upvotes/downvotes, chronological or "hot" sorting, and specialized user roles.
- **Wiki-style Master Posts:** Designated posts for "notes dropping" that allow consecutive edits by multiple authorized members with a full version history.
- **Verified Access:** Read-only access for general guests, while active features (posting, scoring, etc.) are securely restricted to `@connect.ust.hk` and `@ust.hk` domain verified members.

## Tech Stack 🛠️

- **Frontend:** React Native (Expo SDK 54) - Written in TypeScript
- **Navigation:** React Navigation (Native Stack, Bottom Tabs)
- **Backend & Auth:** Supabase (PostgreSQL, Authentication)
- **Offline Storage:** AsyncStorage / React Native offline caching 
- **Calendar Scraper:** Python (BeautifulSoup4, ics)

## Getting Started 🚀

### Prerequisites
- Node.js (v18+)
- npm
- [Expo Go](https://expo.dev/go) app on your physical device (iOS/Android) 
- Supabase instance 

### Installation

1. **Clone the repository**
   ```bash
   git clone <repo-url>
   cd HKUST-Archery-App
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Setup**
   Update the `supabaseUrl` and `supabaseAnonKey` in `src/services/supabase.ts` with your active Supabase instance details.

4. **Start the development server**
   ```bash
   npx expo start
   ```

5. **Scan & Run**
   Open the **Expo Go** app on your phone and scan the QR code displayed in your terminal.

## Project Structure 📁

- `/src/navigation/` - React Navigation stack and tab routers.
- `/src/screens/` - Distinct UI views (`ScorePad`, `Calendar`, `Forum`).
- `/src/services/` - Supabase config and Python script (`hkaa_scraper.py`) for syncing the HKAA events.
- `/src/utils/` - Helpers for offline syncing and calculation logic.
