import { readHostMessage } from "../frame.js";
import { startFireworks } from "../fireworks.js";

// Frame entry. The static illustration stays in the document as the fallback; the stylesheet
// hands over to the canvas once it is ready.
const doc = document;
if (doc.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches !== true) {
  const canvas = doc.createElement("canvas");
  canvas.className = "decoration-fireworks";
  doc.body.prepend(canvas);
  const fireworks = startFireworks(canvas);
  window.addEventListener("message", event => {
    const message = readHostMessage(event, window.parent);
    if (message?.type === "decoration-pause") fireworks?.pause(message.paused);
  });
}
