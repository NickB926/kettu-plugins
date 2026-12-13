(function () {
  "use strict";
  const { React, ReactNative } = vendetta.metro.common;
  const { before, after, instead } = vendetta.patcher;
  const { findByProps } = vendetta.metro;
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
  const Nothing = () => null;

  // Kettu starts plugins after the chat box is already on screen, and React keeps
  // using the component code it mounted with. So instead of patching the buttons
  // themselves, we change the elements Discord creates on every redraw (jsx calls):
  // Discord's own code then leaves the buttons out.
  function patchChatInput() {
    const D = "modules/chat_input/native/";
    const def = (p) => byPath(p)?.default ?? null;
    const RightActions = def(D + "action_buttons/ChatInputRightActions.tsx");
    const Actions = def(D + "action_buttons/ChatInputActions.tsx");
    const SendButton = def(D + "accessories/ChatInputSendButton.tsx");
    const GiftButton = def(D + "action_buttons/ChatInputActionButtonGift.tsx");
    const VoiceButton = def("modules/voice_messages/native/components/VoiceMessageButton.tsx");
    const rt = findByProps("jsx", "jsxs");
    if (!rt) return log.log("[HideChatButtons] jsx runtime not found");
    log.log(`[HideChatButtons] found ${JSON.stringify({ RightActions: !!RightActions, Actions: !!Actions, SendButton: !!SendButton, GiftButton: !!GiftButton, VoiceButton: !!VoiceButton })}`);

    const pre = (args) => {
      const t = args[0];
      if (!t) return;
      if (storage.gift && (t === RightActions || t === Actions)) {
        args[1] = { ...args[1], shouldShowGiftButton: false };
      } else if (storage.voice && t === SendButton) {
        args[1] = { ...args[1], canSendVoiceMessage: false };
      }
    };
    // Backup: if a gift/mic button element still gets created, swap it for an empty one.
    const post = (args, ret) => {
      const t = args[0];
      if ((storage.gift && t === GiftButton) || (storage.voice && t === VoiceButton)) {
        return React.createElement(Nothing, { key: ret?.key ?? undefined });
      }
    };
    for (const f of ["jsx", "jsxs"]) {
      if (typeof rt[f] !== "function") continue;
      patches.push(before(f, rt, pre), after(f, rt, post));
    }
  }

  function patchTyping() {
    // Tapping the typing indicator opens this sheet; make the tap do nothing.
    const sheet = byPath("modules/custom_typing_indicator/native/openCustomTypingIndicatorAnnounceActionSheet.tsx");
    if (typeof sheet?.openCustomTypingIndicatorAnnounceActionSheet === "function") {
      patches.push(instead("openCustomTypingIndicatorAnnounceActionSheet", sheet, (args, orig) =>
        storage.typing ? undefined : orig(...args)));
    } else log.log("[HideChatButtons] typing sheet not found");
    // No custom style for anyone: everyone gets the normal "is typing..." dots.
    const utils = byPath("modules/custom_typing_indicator/CustomTypingIndicatorUtils.tsx");
    if (typeof utils?.getViewableCustomTypingIndicatorConfig === "function") {
      patches.push(instead("getViewableCustomTypingIndicatorConfig", utils, (args, orig) =>
        storage.typing ? null : orig(...args)));
    } else log.log("[HideChatButtons] typing style not found");
  }

  return {
    onLoad() {
      for (const fn of [patchChatInput, patchTyping]) {
        try {
          fn();
        } catch (e) {
          log.log(`[HideChatButtons] ${fn.name} failed: ${e}`);
        }
      }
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
