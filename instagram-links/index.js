(function () {
  "use strict";
  const { findByProps } = vendetta.metro;
  const { React } = vendetta.metro.common;
  const { before } = vendetta.patcher;
  const { storage } = vendetta.plugin;

  // Fixed public address of the igembed server (a Vercel proxy in front of it).
  const DEFAULT_DOMAIN = "instaview-embed.vercel.app";

  storage.domain ??= ""; // optional manual override; empty = default
  if (storage.domain === "instaview-embed.loca.lt") storage.domain = ""; // old default

  // Whole instagram.com links (with or without www./m.).
  const IG = /https?:\/\/(?:www\.|m\.)?instagram\.com\/[^\s<>()]*/gi;

  function clean(d) {
    return String(d || "").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  }

  // Same path on the embed server, tracking junk dropped, ?img_index kept.
  function target(link, domain) {
    try {
      const u = new URL(link);
      const n = u.searchParams.get("img_index");
      return `https://${domain}${u.pathname}${n && /^\d+$/.test(n) ? `?img_index=${n}` : ""}`;
    } catch {
      return link.replace(/^https?:\/\/(?:www\.|m\.)?instagram\.com/i, `https://${domain}`);
    }
  }

  function fix(text) {
    if (typeof text !== "string" || !text) return text;
    const domain = clean(storage.domain) || DEFAULT_DOMAIN;
    return text.replace(IG, (link, offset) => {
      // Already inside a masked link [text](url): just swap the address.
      if (text.slice(Math.max(0, offset - 2), offset) === "](") return target(link, domain);
      // Show "Instagram" instead of the server address.
      return `[Instagram](${target(link, domain)})`;
    });
  }

  const patches = [];

  function Settings() {
    const { Forms } = vendetta.ui.components;
    const [value, setValue] = React.useState(storage.domain);
    return React.createElement(
      vendetta.metro.common.ReactNative.ScrollView,
      null,
      React.createElement(Forms.FormInput, {
        title: "Embed server address (optional)",
        placeholder: DEFAULT_DOMAIN,
        value,
        onChange: (v) => {
          setValue(v);
          storage.domain = v;
        },
      }),
      React.createElement(Forms.FormText, null,
        `Leave empty to use ${DEFAULT_DOMAIN}. instagram.com links in messages you send are rewritten to it.`),
    );
  }

  return {
    onLoad() {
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
      while (patches.length) patches.pop()();
    },
    settings: Settings,
  };
})()
