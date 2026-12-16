// This runs before editor modules, including when handling imported documents.
(() => {
  const local = (value) => {
    const url = new URL(value, location.href);
    return url.origin === location.origin && !url.username && !url.password;
  };
  const open = window.open.bind(window);
  window.open = (url, ...args) =>
    url && local(url) ? open(url, ...args) : null;
  for (const event of ["click", "auxclick"]) {
    document.addEventListener(
      event,
      (e) => {
        const link = e
          .composedPath()
          .find((node) => node instanceof HTMLAnchorElement);
        if (
          link?.href &&
          !local(link.href) &&
          !(link.download && link.protocol === "data:")
        ) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true,
    );
  }
  for (const name of [
    "RTCPeerConnection",
    "webkitRTCPeerConnection",
    "WebSocket",
    "WebTransport",
    "EventSource",
    "SpeechRecognition",
    "webkitSpeechRecognition",
    "speechSynthesis",
  ]) {
    Reflect.deleteProperty(window, name);
  }
  navigator.sendBeacon = () => false;
})();
