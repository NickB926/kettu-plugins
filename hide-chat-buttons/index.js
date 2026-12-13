(function () {
  "use strict";
  const { React, ReactNative } = vendetta.metro.common;
  const { before, instead } = vendetta.patcher;
  const { storage } = vendetta.plugin;
  const log = vendetta.logger;

  storage.gift ??= true; // gift button next to the text box
  storage.voice ??= true; // microphone (voice message) button
  storage.typing ??= true; // custom typing indicators + the sheet that opens when you tap one

  const byPath = (p) => {
    try {
      return globalThis.bunny?.metro?.findByFilePath?.(p) ?? null;
    } catch {
      return null;
    }
  };

  const patches = [];

  // Run one patch; if Discord moved the file, log it and carry on with the rest.
  function tryPatch(label, fn) {
    try {
      const un = fn();
      if (typeof un === "function") patches.push(un);
      else log.log(`[HideChatButtons] skipped ${label}: not found`);
    } catch (e) {
      log.log(`[HideChatButtons] skipped ${label}: ${e}`);
    }
  }

  // Components are React.memo(fn): patch the inner function.
  const memoType = (mod) => (mod?.default && typeof mod.default.type === "function" ? mod.default : null);

  // Always run Discord's component, then throw its output away. Skipping it would change how
  // many hooks a mounted component runs, and React crashes on that (e.g. on refetch/toggle).
  function hideAfterRender(orig, args, hide) {
    const out = orig(...args);
    return hide ? null : out;
  }

  const DIR = "modules/chat_input/native/";

  return {
    onLoad() {
      // --- Gift button ---
      tryPatch("gift slot", () => {
        const m = memoType(byPath(DIR + "action_buttons/ChatInputRightActions.tsx"));
        return m && before("type", m, (args) => {
          if (storage.gift && args[0]) args[0] = { ...args[0], shouldShowGiftButton: false };
        });
      });
      tryPatch("gift button", () => {
        const m = memoType(byPath(DIR + "action_buttons/ChatInputActionButtonGift.tsx"));
        return m && instead("type", m, (args, orig) => hideAfterRender(orig, args, storage.gift));
      });

      // --- Microphone (voice message) button ---
      tryPatch("send button", () => {
        const m = memoType(byPath(DIR + "accessories/ChatInputSendButton.tsx"));
        return m && before("type", m, (args) => {
          if (storage.voice && args[0]) args[0] = { ...args[0], canSendVoiceMessage: false };
        });
      });
      tryPatch("voice button", () => {
        const m = memoType(byPath("modules/voice_messages/native/components/VoiceMessageButton.tsx"));
        return m && instead("type", m, (args, orig) => hideAfterRender(orig, args, storage.voice));
      });

      // --- Custom typing indicator ---
      // Tapping the typing indicator opens this sheet; make the tap do nothing.
      tryPatch("typing indicator tap", () => {
        const m = byPath("modules/custom_typing_indicator/native/openCustomTypingIndicatorAnnounceActionSheet.tsx");
        return typeof m?.openCustomTypingIndicatorAnnounceActionSheet === "function" &&
          instead("openCustomTypingIndicatorAnnounceActionSheet", m, (args, orig) =>
            storage.typing ? undefined : orig(...args));
      });
      // No custom style for anyone: everyone gets the normal "is typing..." dots.
      tryPatch("typing indicator style", () => {
        const m = byPath("modules/custom_typing_indicator/CustomTypingIndicatorUtils.tsx");
        return typeof m?.getViewableCustomTypingIndicatorConfig === "function" &&
          instead("getViewableCustomTypingIndicatorConfig", m, (args, orig) =>
            storage.typing ? null : orig(...args));
      });
    },
    onUnload() {
      while (patches.length) {
        try {
          patches.pop()();
        } catch {}
      }
    },
    settings() {
      const { Forms } = vendetta.ui.components;
      const [, rerender] = React.useReducer((x) => x + 1, 0);
      const row = (key, label, subLabel) =>
        React.createElement(Forms.FormSwitchRow, {
          label,
          subLabel,
          value: storage[key],
          onValueChange: (v) => {
            storage[key] = v;
            rerender();
          },
        });
      return React.createElement(
        ReactNative.ScrollView,
        null,
        row("gift", "Hide gift button", "The present icon next to the text box."),
        row("voice", "Hide microphone button", "The voice message button."),
        row("typing", "Hide custom typing indicators",
          "Everyone shows the normal typing dots, and tapping the typing indicator does nothing."),
        React.createElement(Forms.FormText, null, "Changes show the next time the chat box redraws (switch channels)."),
      );
    },
  };
})()
