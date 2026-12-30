// The admin's connection to Firebase. These values are not secret: they identify the Firebase project.
// Firebase console > Project settings > Your apps > Web app > Config. Paste them below, then redeploy.
export const firebaseConfig = {
  apiKey: "PASTE_YOUR_API_KEY",
  authDomain: "PASTE.firebaseapp.com",
  projectId: "PASTE",
  appId: "PASTE"
};
// The first owner(s). They can add everyone else in Team. Must match bootOwners() in firestore.rules.
export const OWNER_EMAILS = ['nyakach@crowdol.com'];
export const USE_EMULATORS = false;
