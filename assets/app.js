/* Saint Social
 * Student-only microblog demo.
 * Uses Netlify Functions for shared posts and localStorage for account/session state.
 */

(() => {
  "use strict";

  const STORAGE_KEY = "saint-socail:v1";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const now = () => Date.now();
  const uid = () =>
    "id_" +
    Math.random().toString(16).slice(2) +
    "_" +
    Math.random().toString(16).slice(2);

  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

  const escapeText = (s) =>
    String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");

  function timeAgo(ts) {
    const sec = Math.floor((now() - ts) / 1000);
    if (sec < 6) return "now";
    if (sec < 60) return `${sec}s`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h`;
    const day = Math.floor(hr / 24);
    if (day < 7) return `${day}d`;
    const d = new Date(ts);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  function readStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function writeStore(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function defaultState() {
    const u1 = {
      id: uid(),
      handle: "alex",
      displayName: "Alex R.",
      gradYear: new Date().getFullYear() + 1,
      bio: "If you see this, the demo seed loaded. Make your own account in Settings.",
      color: "#ffbf3c",
      createdAt: now() - 1000 * 60 * 60 * 24 * 40,
      following: [],
      followers: [],
    };
    const u2 = {
      id: uid(),
      handle: "sam",
      displayName: "Sam K.",
      gradYear: new Date().getFullYear() + 2,
      bio: "Saint Social is basically a student Twitter. Keep it kind.",
      color: "#7dd3fc",
      createdAt: now() - 1000 * 60 * 60 * 24 * 30,
      following: [],
      followers: [],
    };
    u1.following = [u2.id];
    u2.followers = [u1.id];

    const p1 = {
      id: uid(),
      authorId: u2.id,
      text: "Welcome to Saint Social. Post updates, follow friends, and keep it student-only.",
      createdAt: now() - 1000 * 60 * 60 * 3,
      likeIds: [],
      media: [],
      replyToId: null,
    };
    const p2 = {
      id: uid(),
      authorId: u1.id,
      text: "Create your own account to get started. This static demo stores data in your browser.",
      createdAt: now() - 1000 * 60 * 40,
      likeIds: [],
      media: [],
      replyToId: null,
    };

    return {
      version: 1,
      createdAt: now(),
      currentUserId: null,
      users: [u1, u2],
      posts: [p1, p2],
      notifications: [],
      draft: "",
    };
  }

  const state = readStore() ?? defaultState();
  // Back-compat: older saves might not have media arrays.
  if (Array.isArray(state.posts)) {
    state.posts.forEach((p) => {
      if (!Array.isArray(p.media)) p.media = [];
    });
  }
  writeStore(state);

  function getUser(id) {
    return state.users.find((u) => u.id === id) ?? null;
  }

  function getUserByHandle(handle) {
    const h = String(handle ?? "").trim().replace(/^@/, "").toLowerCase();
    if (!h) return null;
    return state.users.find((u) => u.handle.toLowerCase() === h) ?? null;
  }

  function currentUser() {
    return getUser(state.currentUserId);
  }

  function isLoggedIn() {
    return !!currentUser();
  }

  function save() {
    writeStore(state);
    renderAll();
  }

  async function apiRequest(path, options = {}) {
    const res = await fetch(path, {
      headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
      ...options,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function loadSharedPosts() {
    try {
      const data = await apiRequest("/api/posts");
      if (Array.isArray(data.posts)) {
        state.posts = data.posts;
        state.posts.forEach((post) => {
          if (!post || typeof post !== "object") return;
          if (!post.authorId || !post.authorHandle) return;
          const existing = getUser(post.authorId) ?? getUserByHandle(post.authorHandle);
          if (existing) return;
          state.users.push({
            id: post.authorId,
            handle: String(post.authorHandle).toLowerCase(),
            displayName: post.authorDisplayName ?? post.authorHandle,
            gradYear: new Date().getFullYear(),
            bio: "",
            color: post.authorColor ?? "#1b5b36",
            createdAt: post.createdAt ?? now(),
            following: [],
            followers: [],
          });
        });
        writeStore(state);
        renderAll();
      }
    } catch {
      // Keep local behavior when API is unavailable.
    }
  }

  async function pushPostToServer(post) {
    try {
      await apiRequest("/api/posts", { method: "POST", body: JSON.stringify({ post }) });
    } catch {
      // Keep local behavior when API is unavailable.
    }
  }

  async function deletePostFromServer(postId) {
    try {
      await apiRequest(`/api/posts/${encodeURIComponent(postId)}`, { method: "DELETE" });
    } catch {
      // Keep local behavior when API is unavailable.
    }
  }

  function makeInitials(name) {
    const parts = String(name ?? "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!parts.length) return "SS";
    const a = parts[0][0] ?? "S";
    const b = parts.length > 1 ? parts[parts.length - 1][0] : (parts[0][1] ?? "S");
    return (a + b).toUpperCase();
  }

  function avatarEl(user, size = "small") {
    const el = document.createElement("div");
    el.className = "avatar " + size;
    el.style.background =
      `radial-gradient(16px 16px at 30% 25%, rgba(255,255,255,.25), transparent 60%), ` +
      (user?.color ?? "#0f1b33");
    el.textContent = makeInitials(user?.displayName ?? "Saint Social");
    return el;
  }

  function navLink(label, href, badgeText = "") {
    const a = document.createElement("a");
    a.href = href;
    a.dataset.nav = "1";
    a.innerHTML = `<span>${escapeText(label)}</span>${badgeText ? `<span class="pill">${escapeText(badgeText)}</span>` : ""}`;
    return a;
  }

  function goto(hash) {
    location.hash = hash;
  }

  function routeParts() {
    const raw = location.hash.replace(/^#/, "");
    const p = raw.startsWith("/") ? raw.slice(1) : raw;
    const parts = p.split("/").filter(Boolean);
    return parts;
  }

  function setActiveNav() {
    const parts = routeParts();
    const page = parts[0] ?? (isLoggedIn() ? "home" : "welcome");
    $$("#nav a[data-nav]").forEach((a) => {
      const target = a.getAttribute("href")?.replace(/^#\/?/, "") ?? "";
      const tPage = target.split("/")[0] ?? "";
      if (tPage === page) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  function renderTopbarActions() {
    const host = $("#topbarActions");
    host.innerHTML = "";

    if (!isLoggedIn()) {
      const b = document.createElement("button");
      b.className = "btn primary";
      b.textContent = "Sign In";
      b.addEventListener("click", () => goto("#/sign-in"));
      host.appendChild(b);
      return;
    }

    const u = currentUser();
    const row = document.createElement("div");
    row.className = "row";

    const me = document.createElement("button");
    me.className = "btn";
    me.title = "Your profile";
    me.innerHTML = `<span class="kicker">@${escapeText(u.handle)}</span>`;
    me.addEventListener("click", () => goto(`#/profile/${encodeURIComponent(u.handle)}`));

    const logout = document.createElement("button");
    logout.className = "btn ghost";
    logout.textContent = "Log out";
    logout.addEventListener("click", () => {
      state.currentUserId = null;
      save();
      goto("#/welcome");
    });

    row.appendChild(me);
    row.appendChild(logout);
    host.appendChild(row);
  }

  function renderNav() {
    const host = $("#nav");
    host.innerHTML = "";

    const wrap = document.createElement("div");
    wrap.className = "panel";

    if (!isLoggedIn()) {
      wrap.appendChild(navLink("Welcome", "#/welcome"));
      wrap.appendChild(navLink("Sign In", "#/sign-in"));
      wrap.appendChild(navLink("Sign Up", "#/sign-up"));
      wrap.appendChild(navLink("Explore", "#/explore"));
      wrap.appendChild(navLink("Rules", "#/rules"));
      host.appendChild(wrap);
      return;
    }

    const me = currentUser();
    wrap.appendChild(navLink("Home", "#/home"));
    wrap.appendChild(navLink("Explore", "#/explore"));
    wrap.appendChild(navLink("Notifications", "#/notifications"));
    wrap.appendChild(navLink("Profile", `#/profile/${encodeURIComponent(me.handle)}`));
    wrap.appendChild(navLink("Settings", "#/settings"));
    host.appendChild(wrap);
  }

  function renderWhoToFollow() {
    const host = $("#whoPanel");
    host.innerHTML = "";

    const p = document.createElement("div");
    p.className = "panel-title";
    p.textContent = isLoggedIn() ? "Who To Follow" : "Peek";
    host.appendChild(p);

    const me = currentUser();
    const meFollowing = new Set(me?.following ?? []);

    const candidates = state.users
      .filter((u) => !me || u.id !== me.id)
      .filter((u) => !me || !meFollowing.has(u.id))
      .slice(0, 4);

    if (!candidates.length) {
      const m = document.createElement("p");
      m.className = "muted";
      m.textContent = "No suggestions right now.";
      host.appendChild(m);
      return;
    }

    candidates.forEach((u) => {
      const row = document.createElement("div");
      row.className = "row";
      row.style.margin = "10px 0";

      row.appendChild(avatarEl(u, "tiny"));

      const info = document.createElement("div");
      info.className = "grow";
      info.innerHTML = `<div class="name">${escapeText(u.displayName)}</div><div class="handle">@${escapeText(u.handle)} • ${escapeText(u.gradYear)}</div>`;
      row.appendChild(info);

      const btn = document.createElement("button");
      btn.className = "btn small primary";
      btn.textContent = me ? "Follow" : "View";
      btn.addEventListener("click", () => {
        if (!me) {
          goto(`#/profile/${encodeURIComponent(u.handle)}`);
          return;
        }
        followUser(u.id);
      });
      row.appendChild(btn);

      host.appendChild(row);
    });
  }

  function createNotification(toUserId, type, fromUserId, postId) {
    state.notifications.unshift({
      id: uid(),
      userId: toUserId,
      type,
      fromUserId,
      postId: postId ?? null,
      createdAt: now(),
      read: false,
    });
  }

  function followUser(targetId) {
    const me = currentUser();
    if (!me) return;
    if (targetId === me.id) return;
    if (!me.following.includes(targetId)) me.following.unshift(targetId);
    const t = getUser(targetId);
    if (t && !t.followers.includes(me.id)) t.followers.unshift(me.id);
    if (t) createNotification(t.id, "follow", me.id, null);
    save();
  }

  function unfollowUser(targetId) {
    const me = currentUser();
    if (!me) return;
    me.following = me.following.filter((x) => x !== targetId);
    const t = getUser(targetId);
    if (t) t.followers = t.followers.filter((x) => x !== me.id);
    save();
  }

  function likePost(postId) {
    const me = currentUser();
    if (!me) return;
    const p = state.posts.find((x) => x.id === postId);
    if (!p) return;
    const on = p.likeIds.includes(me.id);
    if (on) p.likeIds = p.likeIds.filter((x) => x !== me.id);
    else p.likeIds.unshift(me.id);
    if (!on && p.authorId !== me.id) createNotification(p.authorId, "like", me.id, p.id);
    save();
  }

  async function createPost({ text, replyToId = null, media = [] }) {
    const me = currentUser();
    if (!me) return { ok: false, err: "Not signed in." };

    const t = String(text ?? "").replace(/\r/g, "").trim();
    const m = Array.isArray(media) ? media : [];
    if (!t && !m.length) return { ok: false, err: "Write something or add media first." };
    if (t.length > 280) return { ok: false, err: "Keep it to 280 characters." };
    if (m.length > 4) return { ok: false, err: "Up to 4 media items per post." };

    const post = {
      id: uid(),
      authorId: me.id,
      authorHandle: me.handle,
      authorDisplayName: me.displayName,
      authorColor: me.color,
      text: t,
      createdAt: now(),
      likeIds: [],
      media: m,
      replyToId: replyToId ?? null,
    };
    state.posts.unshift(post);

    if (replyToId) {
      const parent = state.posts.find((p) => p.id === replyToId);
      if (parent && parent.authorId !== me.id) createNotification(parent.authorId, "reply", me.id, post.id);
    }

    save();
    await pushPostToServer(post);
    return { ok: true, post };
  }

  function approxBytesFromDataUrl(dataUrl) {
    const s = String(dataUrl ?? "");
    const i = s.indexOf(",");
    if (i < 0) return s.length;
    const meta = s.slice(0, i);
    const payload = s.slice(i + 1);
    if (meta.includes(";base64")) return Math.floor((payload.length * 3) / 4);
    return payload.length;
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result ?? ""));
      fr.onerror = () => reject(fr.error ?? new Error("read failed"));
      fr.readAsDataURL(file);
    });
  }

  function loadImageMeta(dataUrl) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth || img.width, height: img.naturalHeight || img.height });
      img.onerror = () => resolve({ width: null, height: null });
      img.src = dataUrl;
    });
  }

  function loadVideoMeta(dataUrl) {
    return new Promise((resolve) => {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.onloadedmetadata = () => resolve({ duration: Number.isFinite(v.duration) ? v.duration : null });
      v.onerror = () => resolve({ duration: null });
      v.src = dataUrl;
    });
  }

  async function compressImageToDataUrl(file, { maxDim = 1600, quality = 0.82 } = {}) {
    // For non-images, caller shouldn't use this.
    const original = await readFileAsDataUrl(file);
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("image load failed"));
      img.src = original;
    });

    const w0 = img.naturalWidth || img.width;
    const h0 = img.naturalHeight || img.height;
    const scale = Math.min(1, maxDim / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);

    // Use JPEG to keep size down unless original is PNG with transparency (we can't easily detect here),
    // so default to JPEG.
    const out = canvas.toDataURL("image/jpeg", clamp(quality, 0.5, 0.92));
    return out;
  }

  async function fileToMediaItem(file) {
    const type = String(file?.type ?? "");
    const name = String(file?.name ?? "");

    if (type.startsWith("image/")) {
      // Compress images so localStorage doesn't fill instantly.
      const dataUrl = await compressImageToDataUrl(file, { maxDim: 1600, quality: 0.82 });
      const bytes = approxBytesFromDataUrl(dataUrl);
      if (bytes > 3_000_000) throw new Error("Image is too large even after compression (max ~3MB). Try a smaller image.");
      const meta = await loadImageMeta(dataUrl);
      return { kind: "image", mime: "image/jpeg", name, dataUrl, bytes, width: meta.width, height: meta.height };
    }

    if (type.startsWith("video/")) {
      const dataUrl = await readFileAsDataUrl(file);
      const bytes = approxBytesFromDataUrl(dataUrl);
      // LocalStorage is usually small (often around 5-10MB). Keep videos very small.
      if (bytes > 8_000_000) throw new Error("Video is too large for this static build (max ~8MB).");
      const meta = await loadVideoMeta(dataUrl);
      return { kind: "video", mime: type || "video/mp4", name, dataUrl, bytes, duration: meta.duration };
    }

    throw new Error("Unsupported file type. Use images or videos.");
  }

  async function deletePost(postId) {
    const me = currentUser();
    if (!me) return;
    const p = state.posts.find((x) => x.id === postId);
    if (!p) return;
    if (p.authorId !== me.id) return;
    const toDelete = new Set([postId]);
    // Delete replies too (simple cascade).
    let grew = true;
    while (grew) {
      grew = false;
      state.posts.forEach((pp) => {
        if (pp.replyToId && toDelete.has(pp.replyToId) && !toDelete.has(pp.id)) {
          toDelete.add(pp.id);
          grew = true;
        }
      });
    }
    state.posts = state.posts.filter((x) => !toDelete.has(x.id));
    save();
    await Promise.all(Array.from(toDelete).map((id) => deletePostFromServer(id)));
  }

  function userFeedPosts(userId, mode = "home") {
    const allowed = (p) => !p.replyToId; // Feed shows top-level posts. Replies show on detail.

    if (mode === "profile") {
      return state.posts
        .filter((p) => p.authorId === userId)
        .sort((a, b) => b.createdAt - a.createdAt);
    }

    // Home feed: all top-level posts (shared timeline).
    return state.posts
      .filter((p) => allowed(p))
      .sort((a, b) => b.createdAt - a.createdAt);

  }

  function renderPost(post, { showThreadLink = true, showReplyContext = true } = {}) {
    const me = currentUser();
    const author = getUser(post.authorId) ?? {
      handle: post.authorHandle ?? "unknown",
      displayName: post.authorDisplayName ?? "Unknown",
      color: post.authorColor ?? "#1b5b36",
    };
    const canLike = !!me;
    const isLiked = !!me && post.likeIds.includes(me.id);
    const canDelete = !!me && post.authorId === me.id;

    const root = document.createElement("div");
    root.className = "post";
    root.dataset.postId = post.id;

    root.appendChild(avatarEl(author, "small"));

    const main = document.createElement("div");
    main.className = "post-main";

    const head = document.createElement("div");
    head.className = "post-head";
    head.innerHTML =
      `<span class="name">${escapeText(author?.displayName ?? "Unknown")}</span>` +
      ` <span class="handle">@${escapeText(author?.handle ?? "unknown")}</span>` +
      ` <span class="time">• ${escapeText(timeAgo(post.createdAt))}</span>`;
    main.appendChild(head);

    if (showReplyContext && post.replyToId) {
      const parent = state.posts.find((p) => p.id === post.replyToId);
      const parentUser = parent ? getUser(parent.authorId) : null;
      const ctx = document.createElement("div");
      ctx.className = "hint";
      ctx.innerHTML = `Replying to <a href="#/post/${encodeURIComponent(post.replyToId)}" class="handle">@${escapeText(parentUser?.handle ?? "unknown")}</a>`;
      main.appendChild(ctx);
    }

    const text = document.createElement("div");
    text.className = "post-text";
    text.textContent = post.text;
    main.appendChild(text);

    if (Array.isArray(post.media) && post.media.length) {
      const media = document.createElement("div");
      media.className = "media-grid";
      post.media.slice(0, 4).forEach((m) => {
        const kind = m?.kind;
        if (kind === "image") {
          const img = document.createElement("img");
          img.loading = "lazy";
          img.alt = m?.name ? `Image: ${m.name}` : "Image";
          img.src = m?.dataUrl ?? "";
          img.className = "media";
          media.appendChild(img);
        } else if (kind === "video") {
          const v = document.createElement("video");
          v.controls = true;
          v.preload = "metadata";
          v.src = m?.dataUrl ?? "";
          v.className = "media";
          media.appendChild(v);
        }
      });
      main.appendChild(media);
    }

    const actions = document.createElement("div");
    actions.className = "post-actions";

    const reply = document.createElement("span");
    reply.className = "chip";
    reply.innerHTML = `<a href="#/post/${encodeURIComponent(post.id)}">Reply</a>`;
    actions.appendChild(reply);

    const like = document.createElement("button");
    like.className = "chip" + (isLiked ? " on" : "");
    like.type = "button";
    like.disabled = !canLike;
    like.title = canLike ? "Like" : "Sign in to like";
    like.textContent = `${isLiked ? "Liked" : "Like"} (${post.likeIds.length})`;
    like.addEventListener("click", () => likePost(post.id));
    actions.appendChild(like);

    if (showThreadLink) {
      const open = document.createElement("span");
      open.className = "chip";
      open.innerHTML = `<a href="#/post/${encodeURIComponent(post.id)}">Open</a>`;
      actions.appendChild(open);
    }

    if (canDelete) {
      const del = document.createElement("button");
      del.className = "chip bad";
      del.type = "button";
      del.textContent = "Delete";
      del.addEventListener("click", () => {
        if (confirm("Delete this post (and its replies)?")) deletePost(post.id);
      });
      actions.appendChild(del);
    }

    main.appendChild(actions);
    root.appendChild(main);
    return root;
  }

  function renderComposer({ placeholder = "What’s happening?", onPost, replyToId = null } = {}) {
    const me = currentUser();
    const card = document.createElement("div");
    card.className = "card";

    const header = document.createElement("div");
    header.className = "card-header";
    header.innerHTML = `<h2>${replyToId ? "Write a reply" : "Post"}</h2>`;
    card.appendChild(header);

    const body = document.createElement("div");
    body.className = "card-body";
    card.appendChild(body);

    if (!me) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = "Sign in to post.";
      body.appendChild(p);
      const b = document.createElement("button");
      b.className = "btn primary";
      b.textContent = "Create / Sign in";
      b.addEventListener("click", () => goto("#/welcome"));
      body.appendChild(b);
      return card;
    }

    const row = document.createElement("div");
    row.className = "composer";
    row.appendChild(avatarEl(me, "small"));

    const right = document.createElement("div");
    right.className = "grow";

    const ta = document.createElement("textarea");
    ta.placeholder = placeholder;
    ta.value = replyToId ? "" : (state.draft ?? "");
    ta.maxLength = 280;
    right.appendChild(ta);

    const mediaWrap = document.createElement("div");
    mediaWrap.className = "media-picker";
    mediaWrap.style.marginTop = "10px";

    const mediaRow = document.createElement("div");
    mediaRow.className = "row";

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "btn";
    addBtn.textContent = "Add photo/video";

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "btn ghost";
    clearBtn.textContent = "Clear media";
    clearBtn.disabled = true;

    const mediaHint = document.createElement("div");
    mediaHint.className = "hint";
    mediaHint.textContent = "Up to 4 items. Videos must be small (static demo limits).";
    mediaHint.style.flex = "1";

    mediaRow.appendChild(addBtn);
    mediaRow.appendChild(clearBtn);
    mediaRow.appendChild(mediaHint);
    mediaWrap.appendChild(mediaRow);

    const mediaGrid = document.createElement("div");
    mediaGrid.className = "media-preview";
    mediaWrap.appendChild(mediaGrid);
    right.appendChild(mediaWrap);

    const meta = document.createElement("div");
    meta.className = "row";
    meta.style.marginTop = "10px";

    const counter = document.createElement("div");
    counter.className = "hint";
    counter.textContent = `${ta.value.length}/280`;

    const err = document.createElement("div");
    err.className = "err";
    err.style.display = "none";

    const postBtn = document.createElement("button");
    postBtn.className = "btn primary";
    postBtn.textContent = replyToId ? "Reply" : "Post";

    meta.appendChild(counter);
    meta.appendChild(document.createElement("div")).className = "grow";
    meta.appendChild(postBtn);

    right.appendChild(meta);
    right.appendChild(err);

    row.appendChild(right);
    body.appendChild(row);

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*,video/*";
    fileInput.multiple = true;

    let selectedMedia = [];

    const renderMediaPreview = () => {
      mediaGrid.innerHTML = "";
      clearBtn.disabled = selectedMedia.length === 0;

      selectedMedia.forEach((m, idx) => {
        const tile = document.createElement("div");
        tile.className = "media-tile";

        const top = document.createElement("div");
        top.className = "media-tile-top";
        const label = document.createElement("div");
        label.className = "hint";
        const kb = Math.round((m.bytes ?? approxBytesFromDataUrl(m.dataUrl)) / 1024);
        label.textContent = `${m.kind} • ${kb}KB`;

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "btn small";
        remove.textContent = "Remove";
        remove.addEventListener("click", () => {
          selectedMedia = selectedMedia.filter((_, i) => i !== idx);
          renderMediaPreview();
        });
        top.appendChild(label);
        top.appendChild(remove);
        tile.appendChild(top);

        if (m.kind === "image") {
          const img = document.createElement("img");
          img.className = "media";
          img.alt = m.name ? `Selected image: ${m.name}` : "Selected image";
          img.src = m.dataUrl;
          tile.appendChild(img);
        } else if (m.kind === "video") {
          const v = document.createElement("video");
          v.className = "media";
          v.controls = true;
          v.preload = "metadata";
          v.src = m.dataUrl;
          tile.appendChild(v);
        }

        mediaGrid.appendChild(tile);
      });
    };

    addBtn.addEventListener("click", () => fileInput.click());
    clearBtn.addEventListener("click", () => {
      selectedMedia = [];
      renderMediaPreview();
    });

    fileInput.addEventListener("change", async () => {
      err.style.display = "none";
      const files = Array.from(fileInput.files ?? []);
      fileInput.value = "";
      if (!files.length) return;

      if (selectedMedia.length >= 4) {
        err.textContent = "You already have 4 media items.";
        err.style.display = "block";
        return;
      }

      // Add in order, stop at 4.
      for (const f of files) {
        if (selectedMedia.length >= 4) break;
        try {
          const item = await fileToMediaItem(f);
          selectedMedia.push(item);
        } catch (e) {
          err.textContent = e?.message ? String(e.message) : "Could not add that media file.";
          err.style.display = "block";
          break;
        }
      }
      renderMediaPreview();
    });

    const updateCounter = () => {
      counter.textContent = `${ta.value.length}/280`;
      const n = ta.value.length;
      if (n > 280) counter.classList.add("err");
      else counter.classList.remove("err");
    };
    ta.addEventListener("input", () => {
      updateCounter();
      if (!replyToId) state.draft = ta.value;
      writeStore(state);
    });

    postBtn.addEventListener("click", () => {
      err.style.display = "none";
      (async () => {
        const res = await createPost({ text: ta.value, replyToId, media: selectedMedia });
        if (!res.ok) {
          err.textContent = res.err;
          err.style.display = "block";
          return;
        }
        if (!replyToId) state.draft = "";
        ta.value = "";
        selectedMedia = [];
        renderMediaPreview();
        updateCounter();
        if (onPost) onPost(res.post);
      })();
    });

    updateCounter();
    renderMediaPreview();
    return card;
  }

  function pageCard(title, bodyNodeOrHtml) {
    const c = document.createElement("div");
    c.className = "card";
    const h = document.createElement("div");
    h.className = "card-header";
    h.innerHTML = `<h1>${escapeText(title)}</h1>`;
    const b = document.createElement("div");
    b.className = "card-body";
    if (typeof bodyNodeOrHtml === "string") b.innerHTML = bodyNodeOrHtml;
    else b.appendChild(bodyNodeOrHtml);
    c.appendChild(h);
    c.appendChild(b);
    return c;
  }

  function renderWelcome() {
    const root = document.createElement("div");
    root.style.display = "flex";
    root.style.flexDirection = "column";
    root.style.gap = "12px";

    const intro = document.createElement("div");
    intro.className = "card";
    intro.innerHTML = `
      <div class="card-header"><h1>Welcome</h1></div>
      <div class="card-body">
        <div class="kicker">Saint Social</div>
        <p class="muted" style="margin-top:8px">
          A Twitter-like feed made for students, not teachers. This build runs fully in the browser:
          no server, no database. Perfect for static hosting, demos, and UI work.
        </p>
        <p class="hint" style="margin-top:10px">
          Student-only check here is lightweight. For a real school deployment you’d use SSO (Google/Microsoft),
          moderation, and a real database.
        </p>
      </div>`;
    root.appendChild(intro);

    const form = document.createElement("div");
    form.className = "card";
    form.innerHTML = `
      <div class="card-header"><h2>Get Started</h2></div>
      <div class="card-body">
        <p class="muted">Choose how you want to enter.</p>
        <div class="row" style="margin-top:10px">
          <button class="btn primary" id="gotoSignUp">Sign Up</button>
          <button class="btn" id="gotoSignIn">Sign In</button>
          <button class="btn ghost" id="demoBtn" title="Reseed demo data">Reset Demo</button>
        </div>
        <div id="msg" class="hint" style="margin-top:10px"></div>
      </div>
    `;
    root.appendChild(form);
    const msg = $("#msg", form);
    $("#gotoSignUp", form).addEventListener("click", () => goto("#/sign-up"));
    $("#gotoSignIn", form).addEventListener("click", () => goto("#/sign-in"));

    $("#demoBtn", form).addEventListener("click", () => {
      if (!confirm("Reset demo data? This will replace your local Saint Social data.")) return;
      const fresh = defaultState();
      Object.keys(state).forEach((k) => delete state[k]);
      Object.assign(state, fresh);
      writeStore(state);
      renderAll();
      goto("#/welcome");
      msg.innerHTML = `<span class="ok">Demo reset.</span>`;
    });

    return root;
  }

  function renderSignIn() {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div class="card-header"><h1>Sign In</h1></div>
      <div class="card-body">
        <label class="kicker">Handle</label>
        <input class="input" id="handle" placeholder="ex: alex" maxlength="20" />
        <div class="hint">Use your existing handle.</div>
        <div class="row" style="margin-top:12px">
          <button class="btn primary" id="signInBtn">Sign In</button>
          <button class="btn ghost" id="backBtn">Back</button>
        </div>
        <div id="msg" class="hint" style="margin-top:10px"></div>
      </div>
    `;
    $("#signInBtn", card).addEventListener("click", () => {
      const msg = $("#msg", card);
      const h = String($("#handle", card).value ?? "").trim().toLowerCase().replace(/^@/, "");
      const existing = getUserByHandle(h);
      if (!existing) {
        msg.innerHTML = `<span class="err">No account found for that handle.</span>`;
        return;
      }
      state.currentUserId = existing.id;
      save();
      goto("#/home");
    });
    $("#backBtn", card).addEventListener("click", () => goto("#/welcome"));
    return card;
  }

  function renderSignUp() {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div class="card-header"><h1>Sign Up</h1></div>
      <div class="card-body">
        <div class="grid2">
          <div>
            <label class="kicker">Handle</label>
            <input class="input" id="handle" placeholder="ex: alex" maxlength="20" />
            <div class="hint">Letters/numbers/underscore. No spaces.</div>
          </div>
          <div>
            <label class="kicker">Graduation Year</label>
            <input class="input" id="gradYear" inputmode="numeric" placeholder="ex: 2028" maxlength="4" />
            <div class="hint">Used for student-only gate.</div>
          </div>
        </div>
        <div style="margin-top:10px">
          <label class="kicker">Display Name</label>
          <input class="input" id="displayName" placeholder="ex: Alex R." maxlength="30" />
        </div>
        <div style="margin-top:10px" class="row">
          <label class="row" style="gap:10px; align-items:flex-start">
            <input type="checkbox" id="studentOnly" />
            <span class="muted">I’m a student. This space is not for teachers/staff.</span>
          </label>
        </div>
        <div class="row" style="margin-top:12px">
          <button class="btn primary" id="signUpBtn">Create Account</button>
          <button class="btn ghost" id="backBtn">Back</button>
        </div>
        <div id="msg" class="hint" style="margin-top:10px"></div>
      </div>
    `;
    $("#signUpBtn", card).addEventListener("click", () => {
      const msg = $("#msg", card);
      msg.textContent = "";
      const h = String($("#handle", card).value ?? "").trim().toLowerCase().replace(/^@/, "");
      const y = Number.parseInt(String($("#gradYear", card).value ?? "").trim(), 10);
      const dn = String($("#displayName", card).value ?? "").trim();
      const studentOnly = $("#studentOnly", card).checked;
      const validate = validateStudentSignup({ handle: h, gradYear: y, displayName: dn, studentOnly });
      if (!validate.ok) {
        msg.innerHTML = `<span class="err">${escapeText(validate.err)}</span>`;
        return;
      }
      if (getUserByHandle(h)) {
        msg.innerHTML = `<span class="err">That handle is already taken. Try signing in.</span>`;
        return;
      }
      const user = {
        id: uid(),
        handle: h,
        displayName: dn,
        gradYear: y,
        bio: "",
        color: pickNiceColor(h),
        createdAt: now(),
        following: [],
        followers: [],
      };
      state.users.unshift(user);
      state.currentUserId = user.id;
      save();
      goto("#/home");
    });
    $("#backBtn", card).addEventListener("click", () => goto("#/welcome"));
    return card;
  }

  function validateStudentSignup({ handle, gradYear, displayName, studentOnly }) {
    if (!studentOnly) return { ok: false, err: "Please confirm you’re a student." };

    const h = String(handle ?? "").trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(h))
      return { ok: false, err: "Handle must be 3-20 characters: letters, numbers, underscore." };

    // Lightweight "not teachers" gate (UI-level only).
    const blocked = ["teacher", "staff", "admin", "principal", "dean", "mr_", "ms_", "mrs_", "coach"];
    if (blocked.some((w) => h.includes(w))) return { ok: false, err: "That handle looks staff-ish. Pick a student handle." };

    const y = Number(gradYear);
    const thisYear = new Date().getFullYear();
    // Allow current students: thisYear..thisYear+6
    if (!Number.isFinite(y) || y < thisYear || y > thisYear + 6)
      return { ok: false, err: `Graduation year should be between ${thisYear} and ${thisYear + 6}.` };

    const dn = String(displayName ?? "").trim();
    if (dn.length < 2) return { ok: false, err: "Display name is too short." };
    return { ok: true };
  }

  function pickNiceColor(seed) {
    const palette = ["#ffbf3c", "#7dd3fc", "#34d399", "#fb7185", "#a78bfa", "#f472b6", "#f97316"];
    let n = 0;
    const s = String(seed ?? "");
    for (let i = 0; i < s.length; i++) n = (n + s.charCodeAt(i) * (i + 1)) % 997;
    return palette[n % palette.length];
  }

  function renderRules() {
    const el = document.createElement("div");
    el.innerHTML = `
      <div class="kicker">House Rules</div>
      <ol class="muted" style="margin:10px 0 0; padding-left:18px; line-height:1.5">
        <li>Students only (no teachers/staff monitoring here in spirit).</li>
        <li>No bullying, doxxing, or harassment. Be normal.</li>
        <li>No illegal content. No threats. No hate.</li>
        <li>Remember: this demo build stores everything locally in the browser.</li>
      </ol>
      <p class="hint" style="margin-top:10px">
        If you want this to be real: add school SSO, moderation, reporting, admin roles, and a backend.
      </p>
    `;
    return pageCard("Rules", el);
  }

  function renderHome() {
    const root = document.createElement("div");
    root.style.display = "flex";
    root.style.flexDirection = "column";
    root.style.gap = "12px";

    root.appendChild(renderComposer({ onPost: () => goto("#/home") }));

    const feed = document.createElement("div");
    feed.className = "card";
    feed.innerHTML = `<div class="card-header"><h2>Home Feed</h2><div class="hint">You + people you follow</div></div>`;

    const body = document.createElement("div");
    body.style.padding = "0";
    feed.appendChild(body);

    const me = currentUser();
    const posts = me ? userFeedPosts(me.id, "home") : state.posts.filter((p) => !p.replyToId);
    if (!posts.length) {
      const empty = document.createElement("div");
      empty.className = "card-body";
      empty.innerHTML = `<p class="muted">No posts yet. Follow someone in the sidebar, then refresh your feed.</p>`;
      feed.appendChild(empty);
    } else {
      posts.slice(0, 80).forEach((p) => body.appendChild(renderPost(p)));
    }

    root.appendChild(feed);
    return root;
  }

  function renderExplore() {
    const root = document.createElement("div");
    root.style.display = "flex";
    root.style.flexDirection = "column";
    root.style.gap = "12px";

    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div class="card-header">
        <h1>Explore</h1>
        <div class="hint">Search posts and people</div>
      </div>
      <div class="card-body">
        <div class="row">
          <input class="input grow" id="q" placeholder="Search @handle, names, or post text..." />
          <button class="btn" id="go">Search</button>
        </div>
        <div id="results" style="margin-top:12px"></div>
      </div>
    `;
    root.appendChild(card);

    const q = $("#q", card);
    const results = $("#results", card);
    const run = () => {
      const term = String(q.value ?? "").trim().toLowerCase();
      results.innerHTML = "";
      if (!term) {
        results.innerHTML = `<p class="muted">Try searching for a friend, or a word like "welcome".</p>`;
        return;
      }

      const people = state.users.filter((u) =>
        (`@${u.handle} ${u.displayName} ${u.gradYear}`.toLowerCase().includes(term))
      );
      const posts = state.posts
        .filter((p) => !p.replyToId)
        .filter((p) => p.text.toLowerCase().includes(term))
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 30);

      if (people.length) {
        const h = document.createElement("div");
        h.className = "kicker";
        h.textContent = "People";
        results.appendChild(h);
        people.slice(0, 10).forEach((u) => {
          const row = document.createElement("div");
          row.className = "row";
          row.style.margin = "10px 0";
          row.appendChild(avatarEl(u, "tiny"));
          const info = document.createElement("div");
          info.className = "grow";
          info.innerHTML = `<div class="name">${escapeText(u.displayName)} <span class="handle">@${escapeText(u.handle)}</span></div><div class="hint">Class of ${escapeText(u.gradYear)}</div>`;
          row.appendChild(info);
          const view = document.createElement("button");
          view.className = "btn small";
          view.textContent = "View";
          view.addEventListener("click", () => goto(`#/profile/${encodeURIComponent(u.handle)}`));
          row.appendChild(view);
          results.appendChild(row);
        });
      }

      if (posts.length) {
        const h = document.createElement("div");
        h.className = "kicker";
        h.textContent = "Posts";
        h.style.marginTop = "14px";
        results.appendChild(h);
        const list = document.createElement("div");
        list.className = "card";
        list.style.marginTop = "10px";
        list.style.overflow = "hidden";
        const body = document.createElement("div");
        body.style.padding = "0";
        posts.forEach((p) => body.appendChild(renderPost(p)));
        list.appendChild(body);
        results.appendChild(list);
      }

      if (!people.length && !posts.length) {
        results.innerHTML = `<p class="muted">No matches.</p>`;
      }
    };

    $("#go", card).addEventListener("click", run);
    q.addEventListener("keydown", (e) => {
      if (e.key === "Enter") run();
    });

    run();
    return root;
  }

  function renderNotifications() {
    const me = currentUser();
    if (!me) return renderWelcome();

    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `<div class="card-header"><h1>Notifications</h1><button class="btn small" id="mark">Mark all read</button></div>`;

    const body = document.createElement("div");
    body.className = "card-body";
    card.appendChild(body);

    const mine = state.notifications.filter((n) => n.userId === me.id).slice(0, 60);
    if (!mine.length) {
      body.innerHTML = `<p class="muted">No notifications yet.</p>`;
    } else {
      const list = document.createElement("div");
      list.style.display = "flex";
      list.style.flexDirection = "column";
      list.style.gap = "10px";

      mine.forEach((n) => {
        const from = getUser(n.fromUserId);
        const line = document.createElement("div");
        line.className = "panel subtle";
        const verb =
          n.type === "follow" ? "followed you" :
          n.type === "like" ? "liked your post" :
          n.type === "reply" ? "replied to you" :
          "pinged you";
        line.innerHTML = `
          <div class="row">
            <div class="grow">
              <span class="name">${escapeText(from?.displayName ?? "Someone")}</span>
              <span class="handle">@${escapeText(from?.handle ?? "unknown")}</span>
              <span class="muted"> ${escapeText(verb)}</span>
              <span class="time"> • ${escapeText(timeAgo(n.createdAt))}</span>
            </div>
            ${n.postId ? `<a class="btn small" href="#/post/${encodeURIComponent(n.postId)}">Open</a>` : ""}
          </div>
        `;
        if (!n.read) line.style.borderColor = "rgba(255,191,60,.25)";
        list.appendChild(line);
      });
      body.appendChild(list);
    }

    $("#mark", card).addEventListener("click", () => {
      state.notifications.forEach((n) => {
        if (n.userId === me.id) n.read = true;
      });
      save();
    });

    // Mark visible as read.
    state.notifications.forEach((n) => {
      if (n.userId === me.id) n.read = true;
    });
    writeStore(state);

    return card;
  }

  function renderMessages() {
    const me = currentUser();
    if (!me) return renderWelcome();
    const el = document.createElement("div");
    el.innerHTML = `
      <div class="kicker">Beta</div>
      <p class="muted" style="margin-top:8px">
        Messages are a placeholder in this static build.
      </p>
      <p class="hint" style="margin-top:8px">
        If you want real DMs, we’ll need a backend (or a realtime service) and abuse controls.
      </p>
    `;
    return pageCard("Messages", el);
  }

  function renderProfile(handle) {
    const u = getUserByHandle(handle);
    if (!u) return pageCard("Profile", `<p class="muted">User not found.</p>`);

    const me = currentUser();
    const isMe = !!me && me.id === u.id;
    const following = !!me && me.following.includes(u.id);

    const card = document.createElement("div");
    card.className = "card";

    const hero = document.createElement("div");
    hero.className = "profile-hero";

    const row = document.createElement("div");
    row.className = "row";
    row.appendChild(avatarEl(u, "small"));
    const info = document.createElement("div");
    info.className = "grow";
    info.innerHTML = `
      <div class="name" style="font-size:18px">${escapeText(u.displayName)}</div>
      <div class="handle">@${escapeText(u.handle)} • Class of ${escapeText(u.gradYear)}</div>
      ${u.bio ? `<div class="bio">${escapeText(u.bio)}</div>` : `<div class="bio muted">No bio yet.</div>`}
      <div class="stats">
        <span><b>${u.following.length}</b> following</span>
        <span><b>${u.followers.length}</b> followers</span>
        <span><b>${state.posts.filter((p) => p.authorId === u.id).length}</b> posts</span>
      </div>
    `;
    row.appendChild(info);

    const actions = document.createElement("div");
    actions.className = "row";

    if (!me) {
      const b = document.createElement("button");
      b.className = "btn primary";
      b.textContent = "Sign in to follow";
      b.addEventListener("click", () => goto("#/welcome"));
      actions.appendChild(b);
    } else if (!isMe) {
      const b = document.createElement("button");
      b.className = "btn " + (following ? "" : "primary");
      b.textContent = following ? "Unfollow" : "Follow";
      b.addEventListener("click", () => (following ? unfollowUser(u.id) : followUser(u.id)));
      actions.appendChild(b);
    } else {
      const b = document.createElement("button");
      b.className = "btn";
      b.textContent = "Edit profile";
      b.addEventListener("click", () => goto("#/settings"));
      actions.appendChild(b);
    }

    row.appendChild(actions);
    hero.appendChild(row);
    card.appendChild(hero);

    const feedWrap = document.createElement("div");
    feedWrap.style.padding = "0";

    const posts = userFeedPosts(u.id, "profile").filter((p) => !p.replyToId);
    if (!posts.length) {
      const empty = document.createElement("div");
      empty.className = "card-body";
      empty.innerHTML = `<p class="muted">No posts yet.</p>`;
      card.appendChild(empty);
    } else {
      posts.slice(0, 60).forEach((p) => feedWrap.appendChild(renderPost(p)));
      card.appendChild(feedWrap);
    }

    return card;
  }

  function renderPostDetail(postId) {
    const p = state.posts.find((x) => x.id === postId);
    if (!p) return pageCard("Post", `<p class="muted">Post not found.</p>`);

    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `<div class="card-header"><h1>Thread</h1><a class="btn small" href="#/home">Back</a></div>`;

    const body = document.createElement("div");
    body.style.padding = "0";
    card.appendChild(body);

    // Show parent context (1 level).
    if (p.replyToId) {
      const parent = state.posts.find((x) => x.id === p.replyToId);
      if (parent) body.appendChild(renderPost(parent, { showThreadLink: true, showReplyContext: false }));
    }

    body.appendChild(renderPost(p, { showThreadLink: false, showReplyContext: true }));

    // Replies
    const replies = state.posts
      .filter((x) => x.replyToId === p.id)
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(0, 120);

    const composer = renderComposer({
      placeholder: "Write a reply…",
      replyToId: p.id,
      onPost: () => goto(`#/post/${encodeURIComponent(p.id)}`),
    });

    const wrap = document.createElement("div");
    wrap.style.display = "flex";
    wrap.style.flexDirection = "column";
    wrap.style.gap = "12px";
    wrap.appendChild(composer);

    if (replies.length) {
      const list = document.createElement("div");
      list.className = "card";
      list.innerHTML = `<div class="card-header"><h2>Replies</h2><div class="hint">${replies.length} reply${replies.length === 1 ? "" : "ies"}</div></div>`;
      const lb = document.createElement("div");
      lb.style.padding = "0";
      replies.forEach((r) => lb.appendChild(renderPost(r, { showThreadLink: true, showReplyContext: true })));
      list.appendChild(lb);
      wrap.appendChild(list);
    } else {
      const empty = document.createElement("div");
      empty.className = "panel subtle";
      empty.innerHTML = `<p class="muted">No replies yet. Be first.</p>`;
      wrap.appendChild(empty);
    }

    const page = document.createElement("div");
    page.style.display = "flex";
    page.style.flexDirection = "column";
    page.style.gap = "12px";
    page.appendChild(card);
    page.appendChild(wrap);
    return page;
  }

  function renderSettings() {
    const me = currentUser();
    if (!me) return renderWelcome();

    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div class="card-header"><h1>Settings</h1><div class="hint">Local-only</div></div>
      <div class="card-body">
        <div class="grid2">
          <div>
            <label class="kicker">Display Name</label>
            <input class="input" id="dn" maxlength="30" />
          </div>
          <div>
            <label class="kicker">Handle</label>
            <input class="input" id="h" maxlength="20" />
            <div class="hint">Changing handle updates your profile URL.</div>
          </div>
        </div>
        <div style="margin-top:10px">
          <label class="kicker">Bio</label>
          <textarea id="bio" maxlength="160" placeholder="A short bio..."></textarea>
          <div class="hint">160 characters max.</div>
        </div>
        <div class="row" style="margin-top:10px">
          <button class="btn primary" id="save">Save</button>
          <button class="btn" id="export">Export Data</button>
          <button class="btn" id="import">Import Data</button>
          <button class="btn danger" id="wipe">Wipe Local Data</button>
        </div>
        <div id="msg" class="hint" style="margin-top:10px"></div>
      </div>
    `;

    const dn = $("#dn", card);
    const h = $("#h", card);
    const bio = $("#bio", card);
    const msg = $("#msg", card);
    dn.value = me.displayName ?? "";
    h.value = me.handle ?? "";
    bio.value = me.bio ?? "";

    $("#save", card).addEventListener("click", () => {
      msg.textContent = "";
      const newDn = String(dn.value ?? "").trim();
      const newH = String(h.value ?? "").trim().toLowerCase().replace(/^@/, "");
      const newBio = String(bio.value ?? "").replace(/\r/g, "").trim();

      if (newDn.length < 2) return (msg.innerHTML = `<span class="err">Display name too short.</span>`);
      if (!/^[a-z0-9_]{3,20}$/.test(newH)) return (msg.innerHTML = `<span class="err">Handle must be 3-20 characters: letters, numbers, underscore.</span>`);
      const other = state.users.find((u) => u.id !== me.id && u.handle.toLowerCase() === newH);
      if (other) return (msg.innerHTML = `<span class="err">That handle is taken.</span>`);

      me.displayName = newDn;
      me.handle = newH;
      me.bio = newBio.slice(0, 160);
      save();
      msg.innerHTML = `<span class="ok">Saved.</span>`;
    });

    $("#export", card).addEventListener("click", async () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "saint-socail-export.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      msg.innerHTML = `<span class="ok">Exported.</span>`;
    });

    $("#import", card).addEventListener("click", async () => {
      msg.textContent = "";
      const inp = document.createElement("input");
      inp.type = "file";
      inp.accept = "application/json";
      inp.addEventListener("change", async () => {
        const file = inp.files?.[0];
        if (!file) return;
        const txt = await file.text();
        try {
          const parsed = JSON.parse(txt);
          if (!parsed || typeof parsed !== "object") throw new Error("bad");
          if (!Array.isArray(parsed.users) || !Array.isArray(parsed.posts)) throw new Error("shape");
          Object.keys(state).forEach((k) => delete state[k]);
          Object.assign(state, parsed);
          writeStore(state);
          renderAll();
          msg.innerHTML = `<span class="ok">Imported.</span>`;
        } catch {
          msg.innerHTML = `<span class="err">Import failed. File wasn’t a Saint Social export.</span>`;
        }
      });
      inp.click();
    });

    $("#wipe", card).addEventListener("click", () => {
      if (!confirm("Wipe local Saint Social data? This cannot be undone.")) return;
      localStorage.removeItem(STORAGE_KEY);
      location.reload();
    });

    return card;
  }

  function renderRoute() {
    const host = $("#route");
    host.innerHTML = "";

    const parts = routeParts();
    const page = parts[0] ?? (isLoggedIn() ? "home" : "welcome");

    if (!location.hash) location.hash = "#/" + page;

    if (page === "welcome") host.appendChild(renderWelcome());
    else if (page === "sign-in") host.appendChild(renderSignIn());
    else if (page === "sign-up") host.appendChild(renderSignUp());
    else if (page === "home") host.appendChild(isLoggedIn() ? renderHome() : renderWelcome());
    else if (page === "explore") host.appendChild(renderExplore());
    else if (page === "notifications") host.appendChild(renderNotifications());
    else if (page === "messages") host.appendChild(renderMessages());
    else if (page === "profile") host.appendChild(renderProfile(parts[1] ?? ""));
    else if (page === "post") host.appendChild(renderPostDetail(parts[1] ?? ""));
    else if (page === "settings") host.appendChild(renderSettings());
    else if (page === "rules") host.appendChild(renderRules());
    else host.appendChild(pageCard("Not Found", `<p class="muted">That page doesn’t exist.</p>`));

    setActiveNav();
    renderWhoToFollow();
  }

  function renderAll() {
    renderTopbarActions();
    renderNav();
    renderRoute();
  }

  window.addEventListener("hashchange", () => renderRoute());
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY) {
      const fresh = readStore();
      if (fresh) {
        Object.keys(state).forEach((k) => delete state[k]);
        Object.assign(state, fresh);
        renderAll();
      }
    }
  });

  // Initial render
  renderAll();
  loadSharedPosts();

  // Best-effort offline support when served over http(s).
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }
})();
