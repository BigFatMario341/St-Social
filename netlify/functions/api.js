const { getStore } = require("@netlify/blobs");

const DATA_KEY = "saint-social:data:v1";

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
    body: JSON.stringify(body),
  };
}

function normalizePost(input) {
  if (!input || typeof input !== "object") return null;
  const id = String(input.id || "").trim();
  const authorId = String(input.authorId || input.userId || "").trim();
  const authorHandle = String(input.authorHandle || input.handle || input.username || "")
    .trim()
    .replace(/^@/, "")
    .toLowerCase();
  const authorDisplayName = String(input.authorDisplayName || authorHandle).trim();
  const authorColor = String(input.authorColor || "#1b5b36").trim();
  const text = String(input.text || "").replace(/\r/g, "").trim();
  const createdAt = Number(input.createdAt) || Date.now();
  const likeIds = Array.isArray(input.likeIds) ? input.likeIds.filter((x) => typeof x === "string") : [];
  const media = Array.isArray(input.media) ? input.media : [];
  const replyToId = input.replyToId ? String(input.replyToId) : null;

  if (!id || !authorId || !authorHandle) return null;
  if (!text && media.length === 0) return null;

  return {
    id,
    authorId,
    authorHandle,
    authorDisplayName,
    authorColor,
    text,
    createdAt,
    likeIds,
    media,
    replyToId,
  };
}

function defaultData() {
  return { version: 1, posts: [] };
}

async function readData() {
  const store = getStore("saint-social");
  const raw = await store.get(DATA_KEY, { type: "json" });
  if (!raw || typeof raw !== "object") {
    const seed = defaultData();
    await store.setJSON(DATA_KEY, seed);
    return seed;
  }
  if (!Array.isArray(raw.posts)) raw.posts = [];
  raw.posts = raw.posts.map((p) => normalizePost(p)).filter(Boolean);
  if (!raw.version) raw.version = 1;
  return raw;
}

async function writeData(data) {
  const store = getStore("saint-social");
  await store.setJSON(DATA_KEY, data);
}

exports.handler = async (event) => {
  const method = event.httpMethod;
  const path = event.path.replace(/^\/.netlify\/functions\/api/, "");

  if (path === "/health" && method === "GET") {
    return json(200, { ok: true });
  }

  if (path === "/posts" && method === "GET") {
    const data = await readData();
    const posts = [...data.posts].sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
    return json(200, { posts });
  }

  if (path === "/posts" && method === "POST") {
    try {
      const body = JSON.parse(event.body || "{}");
      const normalized = normalizePost(body?.post);
      if (!normalized) return json(400, { error: "Invalid post payload" });
      const data = await readData();
      const idx = data.posts.findIndex((p) => p.id === normalized.id);
      if (idx >= 0) data.posts[idx] = normalized;
      else data.posts.unshift(normalized);
      await writeData(data);
      return json(200, { ok: true, post: normalized });
    } catch (err) {
      return json(400, { error: err?.message || "Invalid JSON" });
    }
  }

  if (path.startsWith("/posts/") && method === "DELETE") {
    const postId = decodeURIComponent(path.split("/").pop() || "").trim();
    if (!postId) return json(400, { error: "Missing post id" });
    const data = await readData();
    data.posts = data.posts.filter((p) => p.id !== postId && p.replyToId !== postId);
    await writeData(data);
    return json(200, { ok: true });
  }

  return json(404, { error: "Not found" });
};
