import { readHostMessage } from "../frame.js";
import { mountSnowfall, type SnowPointerSink } from "../snow.js";
import snowfield from "../snow.css";

// Frame entry. The host has written the theme, the scriptless fallback and the bounded policy into
// the document; this only mounts the snowfall and takes the input the host has filtered.
const doc = document;
if (doc.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches !== true) {
  const style = doc.createElement("style");
  style.textContent = snowfield;
  doc.head.append(style);
  // The scriptless fallback flakes yield to the drawn field.
  for (const item of doc.querySelectorAll(".decoration-item")) item.remove();
  const sink: SnowPointerSink = {};
  // The plates the host mounts along the top or bottom edge take over the corner frost drawn there.
  const platedEdges = (doc.documentElement.dataset.platedEdges ?? "").split(" ")
    .filter((edge): edge is "top" | "bottom" => edge === "top" || edge === "bottom");
  const motion = mountSnowfall(doc.body, sink, platedEdges);
  motion.setPaused(doc.documentElement.dataset.motionPaused === "true");
  window.addEventListener("message", event => {
    const message = readHostMessage(event, window.parent);
    if (!message) return;
    if (message.type === "decoration-pause") motion.setPaused(message.paused);
    else if (message.phase === "down") sink.press?.({ clientX: message.x, clientY: message.y, pointerId: message.pointerId });
    else if (message.phase === "move") {
      sink.drag?.({ clientX: message.x, clientY: message.y, pointerId: message.pointerId, buttons: message.buttons });
    } else if (message.phase === "up") sink.release?.(message.pointerId);
    else sink.cancel?.();
  });
}
