const ENV_ID = "cloud1-d8gmw1jur6dc98110";
const REGION = "ap-shanghai";
const BASE_URL = "https://cloud1-d8gmw1jur6dc98110-1470332055.tcloudbaseapp.com";
const SDK_URL = "https://static.cloudbase.net/cloudbase-js-sdk/3.10.1/cloudbase.full.js";

export const ADMIN_URL = `${BASE_URL}/cloud-admin/?v=20260928-carousel`;

const REMOTE_ID = {
  jinlou: "jinlou",
  zhifangdi: "zhifangdi",
  nilou: "nilou",
  yiyu: "yiyu-school",
  houhuayuan: "garden",
  niannsiyong: "twenty-four-odes",
};

const AUDIO_LANG = { "普通话": "zh-CN", "粤语": "yue", "英语": "en" };

let appPromise = null;

function loadSdk() {
  if (window.cloudbase) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      await loadSdk();
      const app = window.cloudbase.init({ env: ENV_ID, region: REGION });
      const auth = app.auth({ persistence: "local" });
      if (auth.signInAnonymously) await auth.signInAnonymously();
      else await auth.anonymousAuthProvider().signIn();
      return app;
    })().catch((error) => {
      appPromise = null;
      throw error;
    });
  }
  return appPromise;
}

async function call(app, path) {
  const response = await app.callFunction({
    name: "bijiang-api",
    data: { path, method: "GET", body: null, adminToken: "" },
    parse: true,
  });
  if (!response?.result?.ok) throw new Error(response?.result?.error?.message || "cloud request failed");
  return response.result.response;
}

async function resolveCloudFiles(app, fileIds) {
  const ids = [...new Set(fileIds.filter((id) => typeof id === "string" && id.startsWith("cloud://")))];
  if (!ids.length) return {};
  try {
    const result = await app.getTempFileURL({ fileList: ids });
    return Object.fromEntries((result?.fileList || []).flatMap((file) => {
      const url = file?.tempFileURL || file?.download_url;
      const id = file?.fileID || file?.fileid;
      return id && url ? [[id, url]] : [];
    }));
  } catch {
    return {};
  }
}

function remoteImage(value, files) {
  const path = String(value || "");
  if (!path) return "";
  if (path.startsWith("cloud://")) return files[path] || "";
  if (path.startsWith("https://")) return path;
  if (path.startsWith("/images/")) return "";
  return `${BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

export async function loadRemoteHome() {
  const app = await getApp();
  const home = await call(app, "/home");
  const images = (home?.data?.heroImages || []).filter((item) => typeof item === "string");
  const files = await resolveCloudFiles(app, images);
  return images.map((item) => remoteImage(item, files)).filter(Boolean);
}

export async function applyRemoteHome(images) {
  if (!images?.length) return;
  const slides = [...document.querySelectorAll(".hero-slide")];
  slides.forEach((img, index) => {
    if (images[index]) img.src = images[index];
  });
}

export async function loadRemoteGuide() {
  const app = await getApp();
  const [spots, ...narrations] = await Promise.all([
    call(app, "/spots"),
    ...Object.values(REMOTE_ID).map((id) => call(app, `/spots/${id}/narrations`).catch(() => null)),
  ]);
  const narrationById = Object.fromEntries(
    Object.values(REMOTE_ID).map((id, index) => [id, narrations[index]?.data || []])
  );
  const fileIds = [
    ...(spots?.data || []).map((spot) => spot.coverImage),
    ...Object.values(narrationById).flat().map((item) => item.audioUrl),
  ];
  const files = await resolveCloudFiles(app, fileIds);
  return { spots: spots?.data || [], narrationById, files };
}

export function applyRemoteGuide(data, remote) {
  if (!remote) return data;
  const spotById = Object.fromEntries((remote.spots || []).map((spot) => [spot.id, spot]));

  for (const spot of data.spots) {
    const remoteId = REMOTE_ID[spot.id];
    const source = spotById[remoteId];
    if (source) {
      if (source.name) spot.name = source.name;
      if (source.summary) spot.summary = source.summary;
      const cover = remoteImage(source.coverImage, remote.files);
      if (cover) spot.image.src = cover;
    }

    const tracks = remote.narrationById?.[remoteId] || [];
    for (const track of spot.audio || []) {
      const languageCode = AUDIO_LANG[track.label];
      const narration = tracks.find((item) => item.languageCode === languageCode);
      if (!narration?.audioReady) continue;
      const audioUrl = remoteImage(narration.audioUrl, remote.files);
      if (audioUrl) track.src = audioUrl;
      if (narration.transcript) track.transcript = narration.transcript;
    }
  }
  return data;
}
