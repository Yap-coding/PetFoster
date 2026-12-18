"use strict";

const admin = require("firebase-admin");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions/v2");

admin.initializeApp();
setGlobalOptions({ region: "asia-southeast1", maxInstances: 5 });

const db = admin.firestore();
const buckets = {
  boarding: "boardingRequests",
  fostering: "fosterApplications",
  walking: "walkingRequests"
};
const outcomeOptions = new Set([
  "Reunification agreed",
  "Foster-to-adopt agreed",
  "Placement continues",
  "Other outcome agreed"
]);
const requireAuth = (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to continue.");
  return request.auth.uid;
};
const requireText = (value, label, maxLength) => {
  if (typeof value !== "string" || !value.trim() || value.length > maxLength) {
    throw new HttpsError("invalid-argument", label + " is required and must be under " + maxLength + " characters.");
  }
  return value.trim();
};
const requestRefFor = (kind, id) => {
  if (!buckets[kind] || typeof id !== "string" || !id) {
    throw new HttpsError("invalid-argument", "The care request could not be identified.");
  }
  return db.collection(buckets[kind]).doc(id);
};
const readParticipantRequest = async (uid, kind, id) => {
  const ref = requestRefFor(kind, id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "This care request no longer exists.");
  const data = snap.data();
  if (!(data.participantUids || []).includes(uid)) {
    throw new HttpsError("permission-denied", "You are not a participant in this care request.");
  }
  return { ref, data };
};

exports.createFosterApplication = onCall(async (request) => {
  const uid = requireAuth(request);
  const data = request.data || {};
  const providerUid = requireText(data.providerUid, "Caregiver", 128);
  if (providerUid === uid) throw new HttpsError("failed-precondition", "Choose another caregiver for this application.");
  const petName = requireText(data.petName, "Pet name", 100);
  const careNeeds = requireText(data.careNeeds, "Pet needs", 2500);
  const placementDetails = requireText(data.placementDetails, "Placement details", 2500);
  const emails = Array.isArray(data.coAdopterEmails) ? data.coAdopterEmails.slice(0, 5) : [];
  const participants = new Set([uid, providerUid]);
  const validEmails = [];
  for (const value of emails) {
    if (typeof value !== "string" || value.length > 254 || !value.includes("@")) continue;
    const email = value.trim().toLowerCase();
    validEmails.push(email);
    try {
      const coAdopter = await admin.auth().getUserByEmail(email);
      participants.add(coAdopter.uid);
    } catch (error) {
      if (error.code !== "auth/user-not-found") throw error;
    }
  }
  const ownerProfile = await db.collection("publicProfiles").doc(uid).get();
  const providerProfile = await db.collection("publicProfiles").doc(providerUid).get();
  if (!providerProfile.exists || providerProfile.data().isPublic !== true || !(providerProfile.data().services || []).includes("fostering")) {
    throw new HttpsError("failed-precondition", "This caregiver is not currently listed for fostering.");
  }
  const record = {
    kind: "fostering",
    ownerUid: uid,
    ownerName: ownerProfile.exists ? ownerProfile.data().name || "Pet owner" : "Pet owner",
    providerUid,
    providerName: providerProfile.data().name || "Caregiver",
    participantUids: Array.from(participants),
    coAdopterEmails: validEmails,
    petName,
    placementLength: String(data.placementLength || "").slice(0, 100),
    careNeeds,
    placementDetails,
    status: "pending",
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  };
  const created = await db.collection("fosterApplications").add(record);
  return { requestId: created.id };
});

exports.createBoardingRequest = onCall(async (request) => {
  const uid = requireAuth(request);
  const data = request.data || {};
  const providerUid = requireText(data.providerUid, "Caregiver", 128);
  const startDate = requireText(data.startDate, "Check-in date", 10);
  const endDate = requireText(data.endDate, "Check-out date", 10);
  const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(value + "T00:00:00Z"))
    && new Date(Date.parse(value + "T00:00:00Z")).toISOString().slice(0, 10) === value;
  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const tomorrowString = tomorrow.toISOString().slice(0, 10);
  if (!validDate(startDate) || !validDate(endDate) || startDate < tomorrowString || endDate <= startDate) {
    throw new HttpsError("invalid-argument", "Choose a valid check-in and later check-out date.");
  }
  if (providerUid === uid) throw new HttpsError("failed-precondition", "Choose another caregiver for your request.");
  const providerSnap = await db.collection("publicProfiles").doc(providerUid).get();
  if (!providerSnap.exists || providerSnap.data().isPublic !== true || !(providerSnap.data().services || []).includes("boarding")) {
    throw new HttpsError("failed-precondition", "This caregiver is not currently listed for home boarding.");
  }
  const provider = providerSnap.data();
  if ((provider.availableFrom && startDate < provider.availableFrom) || (provider.availableTo && endDate > provider.availableTo)) {
    throw new HttpsError("failed-precondition", "Those dates are outside this caregiver's listed availability.");
  }
  const existing = await db.collection("boardingRequests").where("providerUid", "==", providerUid).get();
  const collision = existing.docs.some((item) => {
    const stay = item.data();
    return ["confirmed", "in-care"].includes(stay.status) && startDate < stay.endDate && endDate > stay.startDate;
  });
  if (collision) throw new HttpsError("failed-precondition", "The caregiver already has a confirmed stay during those dates.");
  const ownerProfile = await db.collection("publicProfiles").doc(uid).get();
  const petName = requireText(data.petName, "Pet name", 100);
  const careNotes = requireText(data.careNotes, "Care needs", 1800);
  const petCount = Math.min(5, Math.max(1, Number(data.petCount) || 1));
  const record = {
    kind: "boarding", ownerUid: uid,
    ownerName: ownerProfile.exists ? ownerProfile.data().name || "Pet owner" : "Pet owner",
    providerUid, providerName: provider.name || "Caregiver", participantUids: [uid, providerUid],
    petName, petCount, startDate, endDate, careNotes,
    checklist: Array.isArray(data.checklist) ? data.checklist.slice(0, 5) : [],
    status: "pending", createdAt: admin.firestore.FieldValue.serverTimestamp()
  };
  const created = await db.collection("boardingRequests").add(record);
  return { requestId: created.id };
});

exports.setServiceRequestStatus = onCall(async (request) => {
  const uid = requireAuth(request);
  const data = request.data || {};
  const kind = data.kind;
  const next = data.status;
  const { ref, data: current } = await readParticipantRequest(uid, kind, data.requestId);
  const isOwner = uid === current.ownerUid;
  const isProvider = uid === current.providerUid;
  const transitions = {
    boarding: { pending: ["confirmed", "declined"], confirmed: ["in-care"], "in-care": ["completed"] },
    walking: { pending: ["confirmed", "declined"], confirmed: ["completed"] },
    fostering: { pending: ["active", "declined"] }
  };
  const allowed = (transitions[kind] && transitions[kind][current.status] || []).includes(next);
  const cancel = next === "cancelled" && isOwner && ["pending", "confirmed"].includes(current.status);
  if ((!allowed || !isProvider) && !cancel) {
    throw new HttpsError("failed-precondition", "This status change is not allowed for this request.");
  }
  if (kind === "boarding" && next === "confirmed") {
    const existing = await db.collection("boardingRequests").where("providerUid", "==", current.providerUid).get();
    const collision = existing.docs.some((item) => {
      if (item.id === ref.id) return false;
      const stay = item.data();
      return ["confirmed", "in-care"].includes(stay.status)
        && current.startDate < stay.endDate
        && current.endDate > stay.startDate;
    });
    if (collision) throw new HttpsError("failed-precondition", "Another stay now uses some of these dates. Review the request before confirming it.");
  }
  const changes = { status: next, updatedAt: admin.firestore.FieldValue.serverTimestamp() };
  if (kind === "boarding" && next === "in-care") changes.checkedInAt = admin.firestore.FieldValue.serverTimestamp();
  if (kind === "boarding" && next === "completed") changes.checkedOutAt = admin.firestore.FieldValue.serverTimestamp();
  if (kind === "walking" && next === "completed") changes.completedAt = admin.firestore.FieldValue.serverTimestamp();
  await ref.update(changes);
  return { status: next };
});

exports.addCareUpdate = onCall(async (request) => {
  const uid = requireAuth(request);
  const data = request.data || {};
  const { ref, data: careRequest } = await readParticipantRequest(uid, data.kind, data.requestId);
  if (!["active", "in-care", "confirmed"].includes(careRequest.status)) {
    throw new HttpsError("failed-precondition", "Care updates are available during an active service.");
  }
  const text = requireText(data.text, "Care update", 1200);
  const media = Array.isArray(data.media) ? data.media.slice(0, 3) : [];
  for (const item of media) {
    if (!item || typeof item.path !== "string" || !item.path.startsWith("careMedia/" + buckets[data.kind] + "/" + data.requestId + "/" + uid + "/")) {
      throw new HttpsError("invalid-argument", "An uploaded care file has an invalid location.");
    }
    if (typeof item.name !== "string" || item.name.length > 150) {
      throw new HttpsError("invalid-argument", "The care file name is invalid.");
    }
  }
  const update = {
    authorUid: uid,
    author: request.auth.token.name || request.auth.token.email || "Participant",
    text,
    health: String(data.health || "Routine update").slice(0, 80),
    media,
    date: admin.firestore.FieldValue.serverTimestamp()
  };
  const created = await ref.collection("updates").add(update);
  return { updateId: created.id };
});

exports.addPlacementMilestone = onCall(async (request) => {
  const uid = requireAuth(request);
  const data = request.data || {};
  const { ref, data: placement } = await readParticipantRequest(uid, "fostering", data.requestId);
  if (placement.status !== "active") throw new HttpsError("failed-precondition", "Milestones can be added to an active placement.");
  const title = requireText(data.title, "Milestone", 120);
  const outcome = String(data.outcome || "");
  if (outcome && !outcomeOptions.has(outcome)) throw new HttpsError("invalid-argument", "Choose an available placement outcome.");
  const milestone = {
    authorUid: uid,
    author: request.auth.token.name || request.auth.token.email || "Participant",
    title,
    dueDate: String(data.dueDate || "").slice(0, 30),
    note: String(data.note || "").slice(0, 700),
    outcome,
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  };
  const created = await ref.collection("milestones").add(milestone);
  if (outcome) {
    await ref.update({ outcome, outcomeUpdatedAt: admin.firestore.FieldValue.serverTimestamp() });
  }
  return { milestoneId: created.id, outcome: outcome || null };
});

exports.inviteCoAdopter = onCall(async (request) => {
  const uid = requireAuth(request);
  const data = request.data || {};
  const { ref, data: placement } = await readParticipantRequest(uid, "fostering", data.requestId);
  if (!["pending", "active"].includes(placement.status)) {
    throw new HttpsError("failed-precondition", "Co-adopters can only be added to an open placement.");
  }
  const email = requireText(data.email, "Co-adopter account email", 254).toLowerCase();
  let invited;
  try { invited = await admin.auth().getUserByEmail(email); }
  catch (error) {
    if (error.code === "auth/user-not-found") throw new HttpsError("not-found", "Ask the co-adopter to create a PetFoster account first.");
    throw error;
  }
  if (invited.uid === placement.ownerUid || invited.uid === placement.providerUid) {
    throw new HttpsError("already-exists", "This account already participates in the placement.");
  }
  await ref.update({
    participantUids: admin.firestore.FieldValue.arrayUnion(invited.uid),
    coAdopterEmails: admin.firestore.FieldValue.arrayUnion(email),
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  });
  return { invited: true };
});

exports.addCareReview = onCall(async (request) => {
  const uid = requireAuth(request);
  const data = request.data || {};
  const kind = data.kind;
  const { ref, data: completedRequest } = await readParticipantRequest(uid, kind, data.requestId);
  if (completedRequest.ownerUid !== uid || completedRequest.status !== "completed") {
    throw new HttpsError("failed-precondition", "Only the pet owner can review a completed service.");
  }
  if (completedRequest.reviewed === true) throw new HttpsError("already-exists", "A review has already been submitted for this request.");
  const rating = Number(data.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpsError("invalid-argument", "Choose a rating from 1 to 5.");
  const comment = String(data.comment || "").trim().slice(0, 700);
  const profileRef = db.collection("publicProfiles").doc(completedRequest.providerUid);
  const reviewRef = profileRef.collection("reviews").doc();
  await db.runTransaction(async (tx) => {
    const requestSnap = await tx.get(ref);
    if (!requestSnap.exists || requestSnap.data().reviewed === true) {
      throw new HttpsError("already-exists", "A review has already been submitted for this request.");
    }
    const profileSnap = await tx.get(profileRef);
    if (!profileSnap.exists) throw new HttpsError("failed-precondition", "The caregiver profile is unavailable.");
    const profile = profileSnap.data();
    const count = Number(profile.reviewCount || 0);
    const average = Number(profile.ratingAverage || 0);
    const nextCount = count + 1;
    const nextAverage = ((average * count) + rating) / nextCount;
    tx.create(reviewRef, {
      requestId: data.requestId,
      ownerUid: uid,
      ownerName: completedRequest.ownerName || "Pet owner",
      rating,
      comment,
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
    tx.update(profileRef, { reviewCount: nextCount, ratingAverage: nextAverage });
    tx.update(ref, { reviewed: true, reviewedAt: admin.firestore.FieldValue.serverTimestamp() });
  });
  return { ok: true };
});
