import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signInWithRedirect, getRedirectResult, GoogleAuthProvider, signOut, updateProfile } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, getDocs, query, where, setDoc, addDoc, orderBy, limit } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-storage.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-functions.js";

const collectionFor = { boarding: "boardingRequests", fostering: "fosterApplications", walking: "walkingRequests" };
const toIso = function (value) {
  if (value && typeof value.toDate === "function") return value.toDate().toISOString();
  return value || "";
};
const safeFileName = function (name) { return String(name || "upload").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 90); };

export async function createFirebaseBackend(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const storage = getStorage(app);
  const functions = getFunctions(app, "asia-southeast1");
  const ensureUserProfile = async function (user) {
    const profileRef = doc(db, "publicProfiles", user.uid);
    const profileSnap = await getDoc(profileRef);
    if (profileSnap.exists()) return;
    const name = user.displayName || user.email || "PetFoster member";
    await setDoc(profileRef, {
      ownerUid: user.uid,
      name: name,
      initials: name.trim().split(/\s+/).slice(0, 2).map(function (x) { return x[0]; }).join("").toUpperCase(),
      city: "Sibu, Sarawak", services: [], tags: [], bio: "", availability: "", isPublic: false,
      reviewCount: 0, ratingAverage: 0, createdAt: new Date().toISOString()
    });
  };
  const redirectCompletion = getRedirectResult(auth).then(async function (result) {
    if (result && result.user) await ensureUserProfile(result.user);
  }).catch(function (error) {
    console.error("Google sign-in could not be completed:", error);
  });
  const waitAuth = function () {
    if (auth.currentUser) return Promise.resolve(auth.currentUser);
    return new Promise(function (resolve) {
      const off = onAuthStateChanged(auth, function (user) { off(); resolve(user); });
    });
  };
  const currentUid = async function () {
    const user = await waitAuth();
    if (!user) throw new Error("Please sign in first.");
    return user.uid;
  };
  const mediaWithUrls = async function (items) {
    const list = items || [];
    return Promise.all(list.map(async function (item) {
      if (!item.path) return item;
      try { return Object.assign({}, item, { url: await getDownloadURL(ref(storage, item.path)) }); }
      catch (_) { return item; }
    }));
  };
  const loadChildren = async function (requestRef, childName) {
    const snap = await getDocs(collection(requestRef, childName));
    const items = snap.docs.map(function (d) {
      const data = d.data();
      return Object.assign({ id: d.id }, data, { date: toIso(data.date), dueDate: toIso(data.dueDate), createdAt: toIso(data.createdAt) });
    });
    if (childName === "updates") {
      for (const item of items) item.media = await mediaWithUrls(item.media || []);
    }
    return items;
  };
  const api = {
    async getUser() {
      await redirectCompletion;
      const user = await waitAuth();
      if (!user) return null;
      return { uid: user.uid, displayName: user.displayName || user.email || "PetFoster member", email: user.email };
    },
    async signIn(email, password) {
      const result = await signInWithEmailAndPassword(auth, email, password);
      return { uid: result.user.uid, displayName: result.user.displayName || result.user.email, email: result.user.email };
    },
    async signInWithGoogle() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithRedirect(auth, provider);
    },
    async signUp(name, email, password) {
      const result = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(result.user, { displayName: name });
      await setDoc(doc(db, "publicProfiles", result.user.uid), {
        ownerUid: result.user.uid, name: name, initials: name.trim().split(/\s+/).slice(0, 2).map(function (x) { return x[0]; }).join("").toUpperCase(),
        city: "Sibu, Sarawak", services: [], tags: [], bio: "", availability: "", isPublic: false, reviewCount: 0, ratingAverage: 0, createdAt: new Date().toISOString()
      }, { merge: true });
      return { uid: result.user.uid, displayName: name, email: result.user.email };
    },
    async signOut() { await signOut(auth); },
    async getProfiles() {
      const snap = await getDocs(query(collection(db, "publicProfiles"), where("isPublic", "==", true)));
      const profiles = await Promise.all(snap.docs.map(async function (d) {
        const profile = Object.assign({ id: d.id }, d.data());
        if (profile.introPath) {
          try { profile.introUrl = await getDownloadURL(ref(storage, profile.introPath)); } catch (_) {}
        }
        if (profile.profilePhotoPath) {
          try { profile.profilePhotoUrl = await getDownloadURL(ref(storage, profile.profilePhotoPath)); } catch (_) {}
        }
        profile.rating = profile.reviewCount ? Number(profile.ratingAverage || 0).toFixed(1) : "New";
        profile.reviews = Number(profile.reviewCount || 0);
        const reviewSnap = await getDocs(query(collection(db, "publicProfiles", d.id, "reviews"), orderBy("createdAt", "desc"), limit(3)));
        profile.recentReviews = reviewSnap.docs.map(function (review) { return review.data(); });
        return profile;
      }));
      return profiles;
    },
    async getProfile() {
      const user = await waitAuth();
      if (!user) return null;
      const uid = user.uid;
      const snap = await getDoc(doc(db, "publicProfiles", uid));
      if (!snap.exists()) return { id: uid, name: auth.currentUser.displayName || "", city: "Sibu, Sarawak", services: [], tags: [] };
      const profile = Object.assign({ id: uid }, snap.data());
      if (profile.introPath) {
        try { profile.introUrl = await getDownloadURL(ref(storage, profile.introPath)); } catch (_) {}
      }
      if (profile.profilePhotoPath) {
        try { profile.profilePhotoUrl = await getDownloadURL(ref(storage, profile.profilePhotoPath)); } catch (_) {}
      }
      const reviewSnap = await getDocs(query(collection(db, "publicProfiles", uid, "reviews"), orderBy("createdAt", "desc"), limit(3)));
      profile.recentReviews = reviewSnap.docs.map(function (review) { return review.data(); });
      return profile;
    },
    async saveProfile(profile) {
      const uid = await currentUid();
      const clean = Object.assign({}, profile, { ownerUid: uid, isPublic: (profile.services || []).length > 0, updatedAt: new Date().toISOString() });
      delete clean.introVideo;
      delete clean.introUrl;
      delete clean.profilePhotoUrl;
      delete clean.recentReviews;
      await setDoc(doc(db, "publicProfiles", uid), clean, { merge: true });
      return clean;
    },
    async getPets() {
      const user = await waitAuth();
      if (!user) return [];
      const uid = user.uid;
      const snap = await getDocs(query(collection(db, "pets"), where("ownerUid", "==", uid)));
      return snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
    },
    async createPet(pet) {
      const uid = await currentUid();
      const result = await addDoc(collection(db, "pets"), Object.assign({}, pet, { ownerUid: uid, createdAt: new Date().toISOString() }));
      return Object.assign({ id: result.id }, pet);
    },
    async getRequests() {
      const user = await waitAuth();
      if (!user) return [];
      const uid = user.uid;
      const out = [];
      for (const pair of Object.entries(collectionFor)) {
        let snap;
        try { snap = await getDocs(query(collection(db, pair[1]), where("participantUids", "array-contains", uid))); }
        catch (error) { console.error("Firebase request query failed for " + pair[1] + ":", error); throw error; }
        for (const document of snap.docs) {
          const requestRef = doc(db, pair[1], document.id);
          const data = document.data();
          const request = Object.assign({ id: document.id, kind: pair[0] }, data, { startDate: toIso(data.startDate), endDate: toIso(data.endDate), walkDate: toIso(data.walkDate), checkedInAt: toIso(data.checkedInAt), checkedOutAt: toIso(data.checkedOutAt) });
          try { request.updates = await loadChildren(requestRef, "updates"); }
          catch (error) { console.error("Firebase care updates read failed for " + pair[1] + ":", error); throw error; }
          try { request.milestones = await loadChildren(requestRef, "milestones"); }
          catch (error) { console.error("Firebase placement milestones read failed for " + pair[1] + ":", error); throw error; }
          out.push(request);
        }
      }
      return out.sort(function (a, b) { return new Date(b.createdAt || 0) - new Date(a.createdAt || 0); });
    },
    async createRequest(kind, values, provider) {
      const uid = await currentUid();
      if (provider.id === uid) throw new Error("Choose a different caregiver for this request.");
      if (kind === "fostering") {
        return httpsCallable(functions, "createFosterApplication")({
          providerUid: provider.id, providerName: provider.name, petName: values.petName,
          placementLength: values.placementLength, careNeeds: values.careNeeds, placementDetails: values.placementDetails,
          coAdopterEmails: values.coAdopters || []
        });
      }
      if (kind === "boarding") {
        return httpsCallable(functions, "createBoardingRequest")({
          providerUid: provider.id, petName: values.petName, petCount: values.petCount,
          startDate: values.startDate, endDate: values.endDate, careNotes: values.careNotes, checklist: values.checklist || []
        });
      }
      const bucket = collectionFor[kind];
      const userProfile = await getDoc(doc(db, "publicProfiles", uid));
      const ownerName = userProfile.exists() ? userProfile.data().name : (auth.currentUser.displayName || auth.currentUser.email);
      const record = Object.assign({}, values, {
        kind: kind, ownerUid: uid, ownerName: ownerName, providerUid: provider.id, providerName: provider.name,
        participantUids: [uid, provider.id], status: "pending", createdAt: new Date().toISOString()
      });
      const created = await addDoc(collection(db, bucket), record);
      return Object.assign({ id: created.id }, record);
    },
    async changeStatus(request, status) {
      const response = await httpsCallable(functions, "setServiceRequestStatus")({ kind: request.kind, requestId: request.id, status: status });
      return response.data;
    },
    async addUpdate(request, entry) {
      const uid = await currentUid();
      const bucket = collectionFor[request.kind];
      const media = [];
      for (const file of entry.files || []) {
        const path = "careMedia/" + bucket + "/" + request.id + "/" + uid + "/" + Date.now() + "-" + safeFileName(file.name);
        const fileRef = ref(storage, path);
        await uploadBytes(fileRef, file, { contentType: file.type });
        media.push({ path: path, name: file.name, type: file.type });
      }
      return httpsCallable(functions, "addCareUpdate")({
        kind: request.kind, requestId: request.id, text: entry.text, health: entry.health, media: media
      });
    },
    async addMilestone(request, values) {
      return httpsCallable(functions, "addPlacementMilestone")({
        requestId: request.id, title: values.title, dueDate: values.dueDate || "", note: values.note || "", outcome: values.outcome || ""
      });
    },
    async addReview(request, values) {
      return httpsCallable(functions, "addCareReview")({
        kind: request.kind, requestId: request.id, rating: Number(values.rating), comment: values.comment || ""
      });
    },
    async addCoAdopter(request, email) {
      return httpsCallable(functions, "inviteCoAdopter")({ requestId: request.id, email: email });
    },
    async uploadIntro(file) {
      const uid = await currentUid();
      const path = "profileMedia/" + uid + "/intro-" + Date.now() + "-" + safeFileName(file.name);
      const fileRef = ref(storage, path);
      await uploadBytes(fileRef, file, { contentType: file.type });
      return { name: file.name, path: path, url: await getDownloadURL(fileRef) };
    },
    async uploadProfilePhoto(file) {
      const uid = await currentUid();
      const path = "profileMedia/" + uid + "/photo-" + Date.now() + "-" + safeFileName(file.name);
      const fileRef = ref(storage, path);
      await uploadBytes(fileRef, file, { contentType: file.type });
      return { name: file.name, path: path, url: await getDownloadURL(fileRef) };
    }
  };
  return api;
}
