(function () {
  "use strict";
  const { findByProps } = vendetta.metro;
  const { React } = vendetta.metro.common;
  const { before } = vendetta.patcher;
  const { storage } = vendetta.plugin;

  const DEFAULT_DOMAIN = "instaview-embed.loca.lt"; // your igembed server
  if (!storage.domain) storage.domain = DEFAULT_DOMAIN;

  // Matches instagram.com links (with or without www./m.), but not ones already converted.
  const IG = /https?:\/\/(?:www\.|m\.)?instagram\.com\//gi;

  function fix(text) {
    if (typeof text !== "string" || !text) return text;
    const domain = String(storage.domain || "")
      .trim()
      .replace(/^https?:\/\//i, "")
      .replace(/\/+$/, "");
    if (!domain) return text; // no server set yet: leave links alone
    return text.replace(IG, `https://${domain}/`);
  }

  const patches = [];

  function Settings() {
    const { Forms } = vendetta.ui.components;
    const [value, setValue] = React.useState(storage.domain);
    return React.createElement(
      vendetta.metro.common.ReactNative.ScrollView,
      null,
      React.createElement(Forms.FormInput, {
        title: "Embed server address",
        placeholder: "e.g. abc123.app.lhr.life",
        value,
        onChange: (v) => {
          setValue(v);
          storage.domain = v;
        },
      }),
      React.createElement(Forms.FormText, null,
        "instagram.com links in messages you send are rewritten to this address. Leave empty to reset to the default."),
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
