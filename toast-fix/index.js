(function () {
  "use strict";
  // Discord 359+ toasts want { text, icon: <component> }. Kettu still sends
  // { content, icon: <asset id number> }, and drawing a number as a component
  // crashes the app (e.g. on "Plugin refetched"). This converts the old shape.
  const { React, ReactNative, toasts } = vendetta.metro.common;
  const { before } = vendetta.patcher;

  const iconCache = new Map();
  function assetIcon(id) {
    if (!iconCache.has(id)) {
      const AssetIcon = (props) =>
        React.createElement(ReactNative.Image, {
          source: id,
          resizeMode: "contain",
          style: [{ width: 18, height: 18 }, props?.style],
        });
      iconCache.set(id, AssetIcon);
    }
    return iconCache.get(id);
  }

  function fix(t) {
    if (!t || typeof t !== "object") return t;
    const out = { ...t };
    if (out.text == null && out.content != null) out.text = String(out.content);
    const icon = out.icon;
    if (typeof icon === "number") out.icon = assetIcon(icon);
    else if (icon != null && typeof icon !== "function" && typeof icon !== "object") delete out.icon;
    if (out.icon == null) delete out.icon;
    delete out.source;
    return out;
  }

  let unpatch;
  return {
    onLoad() {
      if (!toasts || typeof toasts.open !== "function") return;
      unpatch = before("open", toasts, (args) => {
        // Discord now calls open(key, toast) and shows the 2nd argument.
        // Kettu calls open(toast), so Discord would show `undefined` and crash.
        if (args.length === 1 && args[0] && typeof args[0] === "object") {
          const t = fix(args[0]);
          return [t.key ?? `toastfix-${Date.now()}`, t];
        }
        if (args[1] && typeof args[1] === "object") args[1] = fix(args[1]);
      });
    },
    onUnload() {
      unpatch?.();
      unpatch = undefined;
    },
  };
})()
