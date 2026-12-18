# PetFoster

PetFoster is a responsive web prototype for the FYP project. It follows the report and title registration form: local peer-to-peer home boarding, long-term fostering and a separate dog-walking workflow.

## Run the local demonstration

Install Node.js 22 or newer, open PowerShell in this folder and run:

```powershell
node preview-server.js
```

Then open <http://127.0.0.1:4173>. The demonstration uses fictional Sibu examples and stores changes in the current browser's local storage. The role selector lets you preview the owner, caregiver, co-adopter and walker views. It does not create cloud accounts or upload files.

## Features

- Browse caregiver profiles, service types, rates and date availability.
- Submit date-range home-boarding requests with a pre-boarding checklist.
- Record boarding check-in and check-out timestamps and share care notes.
- Submit a foster application, invite registered co-adopters, share daily updates, upload photos or video and add agreed placement milestones/outcomes.
- Submit a separate date-and-time dog-walking request, confirm it and save a short completion update.
- Maintain caregiver service listings, availability dates, profile photo and introduction video/home-tour clip.
- Leave a review after a completed service.
- Demonstrate role-specific request actions in local demo mode.

The application does not include online payments, payment receipt logging, live GPS, veterinary diagnosis, emergency response or automated identity checks. Service terms and any payments are discussed directly by participants. The pilot area still needs supervisor confirmation; sample listings use Sibu because it appears in the TRF.

## Enable Firebase cloud mode

Cloud mode uses Firebase Authentication, Cloud Firestore, Cloud Storage, Firebase Hosting and Node.js Cloud Functions.

1. Create a Firebase project and register a web app. Enable Email/Password in Authentication and create a Firestore database and Storage bucket.
2. Copy the web app settings into firebase-config.js. These browser settings are public identifiers; never put a service-account key or private credential in that file.
3. Copy .firebaserc.example to .firebaserc and replace the project ID.
4. Install the Firebase CLI and function dependencies:

   ```powershell
   npm install -g firebase-tools
   cd functions
   npm install
   cd ..
   ```

5. Deploy Hosting, functions and security rules:

   ```powershell
   firebase deploy
   ```

The Cloud Functions runtime is Node.js 22. Firebase may require a billing-enabled project for selected cloud services or deployment settings. Check the current project plan, quotas and regional settings before using real participant data.

## Data and privacy

Cloud rules restrict pet records to their owner and requests, foster updates, milestones and care media to authorised participants. Public caregiver listings contain only the fields needed for matching. Care updates accept up to three image/video files, each under 25 MB; profile videos are limited to 60 MB and profile photos to 8 MB. Use fictional records for development. Confirm consent and data retention arrangements with the supervisor before collecting real pet or user data.

## Project status

The FYP report was prepared before implementation and user evaluation. This folder is the first working prototype implementation. No user study or formal functional test results are claimed here. Record actual implementation evidence and execute the planned evaluation before updating the final report's results and conclusions.
