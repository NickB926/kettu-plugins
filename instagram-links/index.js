(function () {
  "use strict";
  const { findByProps } = vendetta.metro;
  const { React } = vendetta.metro.common;
  const { before } = vendetta.patcher;
  const { storage } = vendetta.plugin;

  // The embed server's tunnel address changes when it restarts; the server
  // publishes the current one here.
  const ADDRESS_URL =
    "https://api.github.com/repos/NickB926/kettu-plugins/contents/instagram-links/server.txt";
  const REFRESH_MS = 10 * 60 * 1000;

  storage.domain ??= ""; // manual override; empty = automatic
  if (storage.domain === "instaview-embed.loca.lt") storage.domain = ""; // old default
  let autoDomain = storage.lastAuto || "";

  async function refresh() {
    try {
      const r = await fetch(ADDRESS_URL + "?t=" + Date.now(), {
        headers: { Accept: "application/vnd.github.raw" },
      });
      if (!r.ok) return;
      const t = (await r.text()).trim();
      if (/^[a-z0-9.-]+$/i.test(t)) autoDomain = storage.lastAuto = t;
    } catch {}
  }

  // Whole instagram.com links (with or without www./m.).
  const IG = /https?:\/\/(?:www\.|m\.)?instagram\.com\/[^\s<>()]*/gi;

  // Build the server link: same path, tracking junk dropped, ?img_index kept.
  function target(link, domain) {
    try {
      const u = new URL(link);
      const n = u.searchParams.get("img_index");
      return `https://${domain}${u.pathname}${n && /^\d+$/.test(n) ? `?img_index=${n}` : ""}`;
    } catch {
      return link.replace(/^https?:\/\/(?:www\.|m\.)?instagram\.com/i, `https://${domain}`);
    }
  }

  function clean(d) {
    return String(d || "").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  }

  function fix(text) {
    if (typeof text !== "string" || !text) return text;
    const domain = clean(storage.domain) || clean(autoDomain);
    if (!domain) return text; // address not known yet: leave links alone
    return text.replace(IG, (link, offset) => {
      // Already inside a masked link [text](url): just swap the address.
      if (text.slice(Math.max(0, offset - 2), offset) === "](") return target(link, domain);
      // Show "Instagram" instead of the long server address.
      return `[Instagram](${target(link, domain)})`;
    });
  }

  const patches = [];
  let timer;

  function Settings() {
    const { Forms } = vendetta.ui.components;
    const [value, setValue] = React.useState(storage.domain);
    return React.createElement(
      vendetta.metro.common.ReactNative.ScrollView,
      null,
      React.createElement(Forms.FormInput, {
        title: "Embed server address (optional)",
        placeholder: autoDomain ? `automatic: ${autoDomain}` : "automatic",
        value,
        onChange: (v) => {
          setValue(v);
          storage.domain = v;
        },
      }),
      React.createElement(Forms.FormText, null,
        "Leave empty to use your server's current address automatically. " +
        "instagram.com links in messages you send are rewritten to it."),
    );
  }

  return {
    onLoad() {
      refresh();
      timer = setInterval(refresh, REFRESH_MS);
      const MessageActions = findByProps("sendMessage", "editMessage");
      if (!MessageActions) return;
      // sendMessage(channelId, message, ...)
      patches.push(before("sendMessage", MessageActions, (args) => {
        const msg = args[1];
        if (msg && typeof msg.content === "string") msg.content = fix(msg.content);
      }));
      // editMessage(channelId, messageId, message)
      patches.push(before("editMessage", MessageActions, (args) => {
        const msg = args[2];
        if (msg && typeof msg.content === "string") msg.content = fix(msg.content);
      }));
    },
    onUnload() {
      clearInterval(timer);
      while (patches.length) patches.pop()();
    },
    settings: Settings,
  };
})()
