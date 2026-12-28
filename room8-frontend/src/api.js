import { getSource } from "./source";
// src/api.js

// ---------------- Base URL ----------------
// Set VITE_API_URL in your .env or Netlify environment variables.
// Falls back to the production backend so the app works even if the var is missing.
export const API_URL = (import.meta.env.VITE_API_URL || "https://room8-4dq7.onrender.com")
  .replace(/\/+$/, "");

// ---------------- Local storage helpers ----------------
const LS_KEY     = "user";
const LS_JWT_KEY = "room8_jwt";

export function getToken() {
  return localStorage.getItem(LS_JWT_KEY) || null;
}

export function setToken(token) {
  if (token) localStorage.setItem(LS_JWT_KEY, token);
}

export function removeToken() {
  localStorage.removeItem(LS_JWT_KEY);
}

export function getCurrentUser() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setCurrentUser(u) {
  // Persist every field returned by user.public() so ProfilePage can restore
  // full state on mount without an extra API round-trip.
  const FIELDS = [
    "id", "first_name", "last_name", "email", "profile_complete",
    "photo", "photos",
    "bio", "age", "location", "budget",
    "school", "class_year", "major",
    "housing_type", "room_type",
    "dorm_prefs", "looking_for",
    "is_verified_student", "is_photo_verified", "email_verified", "edu_verified",
  ];
  const toStore = {};
  FIELDS.forEach(f => { toStore[f] = u[f] ?? null; });
  localStorage.setItem(LS_KEY, JSON.stringify(toStore));
}

export function logout() {
  // Native app: stop pushes to this phone (fire-and-forget, needs the token, so before removing it)
  const jwtForPush = getToken();
  import("./push").then(({ unregisterNativePush }) => unregisterNativePush(jwtForPush)).catch(() => {});
  removeToken();
  localStorage.removeItem(LS_KEY);
  // Fire-and-forget: invalidate the token server-side
  fetch(`${API_URL}/api/auth/logout`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeader() },
  }).catch(() => {});
}

export function deleteAccount() {
  return doFetch(`${API_URL}/api/auth/account`, { method: "DELETE" });
}

function isValidJwt(token) {
  // A JWT has exactly 3 base64url segments separated by dots
  return typeof token === "string" && token.split(".").length === 3;
}

function authHeader() {
  const token = getToken();
  if (!isValidJwt(token)) {
    removeToken(); // clear garbage so it doesn't keep causing 422s
    return {};
  }
  return { Authorization: `Bearer ${token}` };
}

// ---------------- Fetch helper ----------------
async function doFetch(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: {
      ...authHeader(),
      ...(opts.headers || {}),
    },
  });

  if (!res.ok) {
    // Token is missing or malformed — clear it so the user gets redirected to login
    if (res.status === 401 || res.status === 422) removeToken();
    let msg = `HTTP ${res.status}`;
    try {
      const j = await res.json();
      if (j?.error) msg = j.error;
      else if (j?.msg) msg = j.msg;
    } catch { /* non-JSON body */ }
    throw new Error(msg);
  }

  // 204 / empty-safe
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// ---------------- Health (optional) ----------------
export function health() {
  return doFetch(`${API_URL}/api/health`);
}

export function getMe() {
  return doFetch(`${API_URL}/api/auth/me`);
}

// ---------------- Auth ----------------
export async function register({ first_name, last_name, email, password, agreed_to_terms }) {
  const data = await doFetch(`${API_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ first_name, last_name, email, password, agreed_to_terms, src: getSource() }),
  });
  if (data?.access_token) setToken(data.access_token);
  return data;
}

export async function login({ email, password }) {
  const data = await doFetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (data?.access_token) setToken(data.access_token);
  return data;
}

export function forgotPassword(email) {
  return doFetch(`${API_URL}/api/auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
}

export function resetPassword(token, new_password) {
  return doFetch(`${API_URL}/api/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, new_password }),
  });
}

export function resendVerification() {
  return doFetch(`${API_URL}/api/auth/resend-verification`, {
    method: "POST",
  });
}

export async function refreshToken() {
  const data = await doFetch(`${API_URL}/api/auth/refresh`, { method: "POST" });
  if (data?.access_token) setToken(data.access_token);
  return data;
}

// ---------------- Candidates / Matches / Swipes ----------------
export function getCandidates(userId, reset = false) {
  const url = reset
    ? `${API_URL}/api/candidates/${userId}?reset=true`
    : `${API_URL}/api/candidates/${userId}`;
  return doFetch(url);
}

export function getMatches(userId) {
  return doFetch(`${API_URL}/api/matches/${userId}`);
}

export function getLikes(userId) {
  return doFetch(`${API_URL}/api/likes/${userId}`);
}

export function likeUser(userId, targetId) {
  return doFetch(`${API_URL}/api/swipe/like`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target_id: targetId }),
  }); // -> { ok: true, matched: boolean }
}

export function skipUser(userId, targetId) {
  return doFetch(`${API_URL}/api/swipe/skip`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target_id: targetId }),
  }); // -> { ok: true }
}

// ---------------- Chat ----------------
export function getChat(userId, peerId) {
  return doFetch(`${API_URL}/api/chat/${peerId}`);
}

export function markMessagesRead(peerId) {
  return doFetch(`${API_URL}/api/chat/${peerId}/read`, { method: "PATCH" });
}

export function sendMessage(peerId, userId, text) {
  return doFetch(`${API_URL}/api/chat/${peerId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  }); // -> { ok: true }
}

// ---------------- Profile ----------------
export function updateProfile(userId, formData) {
  // formData should be a FormData instance (handles file + text fields)
  return doFetch(`${API_URL}/api/profile/${userId}`, {
    method: "PUT",
    body: formData,
    // Don't set Content-Type — browser sets multipart boundary automatically
  });
}

export function getProfile(userId) {
  return doFetch(`${API_URL}/api/profile/${userId}`);
}

export function getProfileStatus() {
  return doFetch(`${API_URL}/api/profile/status`);
}

export function markProfileComplete() {
  return doFetch(`${API_URL}/api/profile/complete`, {
    method: "POST",
  });
}

// ---------------- Report / Block ----------------
export function reportUser(reporterId, reportedId, reason = "inappropriate", notes = "") {
  return doFetch(`${API_URL}/api/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reported_id: reportedId, reason, notes }),
  });
}

export function blockUser(blockerId, blockedId) {
  return doFetch(`${API_URL}/api/block`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ blocked_id: blockedId }),
  });
}

export function unmatchUser(userId, peerId) {
  return doFetch(`${API_URL}/api/match/${peerId}`, {
    method: "DELETE",
  });
}

// ---------------- Compatibility ----------------
export function getCompatibility(userId) {
  return doFetch(`${API_URL}/api/compatibility/${userId}`);
}

// ---------------- Community Board ----------------
export function getPosts(userId, offset = 0) {
  return doFetch(`${API_URL}/api/board?offset=${offset}`);
}

export function createPost(userId, content) {
  return doFetch(`${API_URL}/api/board`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content }),
  });
}

export function deletePost(postId) {
  return doFetch(`${API_URL}/api/board/${postId}`, { method: "DELETE" });
}

export function togglePostLike(userId, postId) {
  return doFetch(`${API_URL}/api/board/${postId}/like`, {
    method: "POST",
  });
}

export function getReplies(postId) {
  return doFetch(`${API_URL}/api/board/${postId}/replies`);
}

export function addReply(userId, postId, content) {
  return doFetch(`${API_URL}/api/board/${postId}/replies`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content }),
  });
}

// ---------------- Survey ----------------
export function saveSurvey(userId, answers) {
  return doFetch(`${API_URL}/api/survey`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ answers }),
  });
}

// ---------------- Roommate Confirmation ----------------
export function getRoommateStatus(peerId) {
  return doFetch(`${API_URL}/api/roommate/status/${peerId}`);
}

export function confirmRoommate(peerId) {
  return doFetch(`${API_URL}/api/roommate/confirm/${peerId}`, { method: "POST" });
}

export function getNotifications() {
  return doFetch(`${API_URL}/api/roommate/notifications`);
}

export function markNotificationRead(notifId) {
  return doFetch(`${API_URL}/api/roommate/notifications/${notifId}/read`, { method: "POST" });
}

// ---------------- Photo gallery ----------------
export function addPhoto(userId, file) {
  const form = new FormData();
  form.append("photo", file);
  return doFetch(`${API_URL}/api/profile/${userId}/photos`, {
    method: "POST",
    body: form,
  });
}

export function removePhoto(userId, url) {
  return doFetch(`${API_URL}/api/profile/${userId}/photos`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
}

// ---------------- Profile photo upload ----------------
export function uploadProfilePhoto(userId, file) {
  const form = new FormData();
  form.append("file", file);
  // No Content-Type header — browser sets multipart/form-data boundary automatically
  return doFetch(`${API_URL}/api/profile/photo`, {
    method: "POST",
    body: form,
  });
}

// ---------------- School unlock gate ----------------
export function getSchoolStatus() {
  return doFetch(`${API_URL}/api/schools/status`);
}

// ---------------- Photo verification ----------------
export function getPhotoVerificationStatus() {
  return doFetch(`${API_URL}/api/verify/photo/status`);
}

export function startPhotoVerification() {
  return doFetch(`${API_URL}/api/verify/photo/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ consent: true }),
  });
}

export function submitPhotoVerification(file) {
  const form = new FormData();
  form.append("selfie", file, file.name || "selfie.jpg");
  return doFetch(`${API_URL}/api/verify/photo/submit`, { method: "POST", body: form });
}

// ---------------- Admin ----------------
export function getAdminMe() {
  return doFetch(`${API_URL}/api/admin/me`);
}

export function adminListVerifications(status = "pending") {
  return doFetch(`${API_URL}/api/admin/verifications?status=${status}`);
}

export function adminReviewVerification(id, approve, reason = "") {
  return doFetch(`${API_URL}/api/admin/verifications/${id}/${approve ? "approve" : "reject"}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
}

export function adminListSchools() {
  return doFetch(`${API_URL}/api/admin/schools`);
}

export function adminUpdateSchool(id, changes) {
  return doFetch(`${API_URL}/api/admin/schools/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
}

export function adminListSources() {
  return doFetch(`${API_URL}/api/admin/sources`);
}

export function adminListReports() {
  return doFetch(`${API_URL}/api/admin/reports`);
}

// ---------------- .edu verification code ----------------
export function sendEduCode(email) {
  return doFetch(`${API_URL}/api/verify/edu/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
}

export function confirmEduCode(code) {
  return doFetch(`${API_URL}/api/verify/edu/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
}

export function acceptTerms() {
  return doFetch(`${API_URL}/api/auth/accept-terms`, { method: "POST" });
}

export function adminBanUser(userId, banned = true) {
  return doFetch(`${API_URL}/api/admin/users/${userId}/ban`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ banned }),
  });
}
