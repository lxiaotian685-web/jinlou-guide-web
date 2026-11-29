const CONTENT_API = "/functions/v1/app?action=cloud-content";
const BASE_URL = "https://cloud1-d8gmw1jur6dc98110-1470332055.tcloudbaseapp.com";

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

async function fetchCloud(scope) {
  const response = await fetch(`${CONTENT_API}&scope=${scope}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`cloud content failed (${response.status})`);
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) throw new Error("cloud content invalid");
  const data = await response.json();
  if (!data?.ok) throw new Error("cloud content rejected");
  return data;
}

function remoteImage(value, files) {
  const path = String(value || "");
  if (!path) return "";
  if (path.startsWith("cloud://")) return files[path] || "";
  if (path.startsWith("https://")) return path;
  return "";
}

export async function loadRemoteHome() {
  const data = await fetchCloud("home");
  return Array.isArray(data.images) ? data.images.filter((item) => typeof item === "string") : [];
}

export async function applyRemoteHome(images) {
  if (!images?.length) return;
  const slides = [...document.querySelectorAll(".hero-slide")];
  slides.forEach((img, index) => {
    if (images[index]) img.src = images[index];
  });
}

export async function loadRemoteGuide() {
  const data = await fetchCloud("guide");
  return {
    spots: Array.isArray(data.spots) ? data.spots : [],
    narrationById: data.narrationById && typeof data.narrationById === "object" ? data.narrationById : {},
    files: data.files && typeof data.files === "object" ? data.files : {},
  };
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
