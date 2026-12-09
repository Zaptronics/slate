// Watching a YouTube or Vimeo player without its script (0.33.0).
//
// A locked video task (`- [>] !video[…](…)`) ticks itself once the video has been played through.
// Slate used to learn how far a video had got by loading YouTube's IFrame API or Vimeo's player.js
// into the page, which a page with a strict Content-Security-Policy refuses (Metatrash's pages allow
// no other site's script), and which would put another company's code beside private documents.
// Both players already talk to the page that holds them with postMessage, and their own scripts are
// only wrappers around that. Slate now speaks it itself, so the page needs only `frame-src` for the
// player, and nothing from YouTube or Vimeo runs in the page.
//
// Every message is taken only from the player's own frame (event.source) and its own origin, read as
// data (numbers and a few known names), and every message sent names the player's origin.

/** The players Slate draws and the origins their frames send from. */
export const PLAYER_ORIGINS = Object.freeze({
  youtube: Object.freeze(['https://www.youtube-nocookie.com', 'https://www.youtube.com']),
  vimeo: Object.freeze(['https://player.vimeo.com']),
});

const players = new Map();
let listening = false;
let nextId = 1;

function onMessage(event) {
  const player = players.get(event.source);
  if (player && event.origin === player.origin) player.receive(event.data);
}

/** A message's data as an object: players send JSON text (YouTube) or objects (Vimeo). */
function readMessage(data) {
  if (typeof data === 'string') {
    if (data.length > 100000) return null;
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
}

const number = value => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** How long a loaded frame has to answer before Slate says it can't follow the video. */
const ANSWER_WITHIN = 30000;

/**
 * Starts watching a player's frame. `provider` is 'youtube' or 'vimeo'; the frame's src must be on
 * one of that player's origins. Calls onTime(seconds, duration, rate) as the video plays (about
 * twice a second), onEnd() when it reaches its end, and onSilent() once if the player hasn't
 * answered 30 seconds after its frame loaded (blocked, or a player that no longer speaks this way).
 * Returns stop(), which forgets the frame.
 */
export function watchPlayer(iframe, provider, { onTime = () => {}, onEnd = () => {}, onSilent = () => {} } = {}) {
  let origin = '';
  try {
    origin = new URL(iframe.src).origin;
  } catch {
    return () => {};
  }
  if (!PLAYER_ORIGINS[provider]?.includes(origin)) return () => {};
  if (!listening) {
    window.addEventListener('message', onMessage);
    listening = true;
  }
  const player = provider === 'youtube' ? youtubePlayer(iframe, origin, onTime, onEnd) : vimeoPlayer(iframe, origin, onTime, onEnd);
  let frameWindow = null;
  let silentTimer = null;
  let silent = false;
  const attach = () => {
    // The frame's window is the same object for the frame's whole life, but it only exists once
    // the frame is in the page.
    if (frameWindow || !iframe.contentWindow) return;
    frameWindow = iframe.contentWindow;
    players.set(frameWindow, player);
  };
  // Until the frame shows the player, its window is the page's own empty one (a lazy frame further
  // down the page, say), and a message for the player's site sent there only puts a warning in the
  // console, several a second. The player is there once the frame's window can't be read from here.
  const onPlayer = () => {
    try {
      void iframe.contentWindow?.location.href;
      return false;
    } catch {
      return true;
    }
  };
  const loaded = () => {
    if (!onPlayer()) return;
    attach();
    player.hello();
    if (silentTimer !== null) clearTimeout(silentTimer);
    silentTimer = setTimeout(() => {
      silentTimer = null;
      if (!player.ready() && !silent) {
        silent = true;
        onSilent();
      }
    }, ANSWER_WITHIN);
  };
  attach();
  iframe.addEventListener('load', loaded);
  // The frame may have loaded already (a cached player).
  loaded();
  return () => {
    iframe.removeEventListener('load', loaded);
    if (silentTimer !== null) clearTimeout(silentTimer);
    player.stop();
    if (frameWindow && players.get(frameWindow) === player) players.delete(frameWindow);
  };
}

// ---- YouTube ------------------------------------------------------------------------------
// The embed page (with enablejsapi=1) answers a page that says {"event":"listening"} with
// "initialDelivery", "onReady" and then "infoDelivery" messages carrying the player's state
// (currentTime, duration, playerState, playbackRate), all as JSON text tagged with the id and
// channel the page gave. The page asks again every quarter second until the player answers.

const YT_PLAYING = 1;
const YT_ENDED = 0;

function youtubePlayer(iframe, origin, onTime, onEnd) {
  const id = nextId++;
  let helloTimer = null;
  let helloUntil = 0;
  let sampleTimer = null;
  let ready = false;
  let state = -1;
  let time = 0;
  let timeAt = 0;
  let duration = 0;
  let rate = 1;

  const send = message => {
    try {
      iframe.contentWindow?.postMessage(JSON.stringify({ ...message, id, channel: 'widget' }), origin);
    } catch {
      // The frame went away.
    }
  };
  const stopHello = () => {
    if (helloTimer !== null) clearInterval(helloTimer);
    helloTimer = null;
  };
  const stopSampling = () => {
    if (sampleTimer !== null) clearInterval(sampleTimer);
    sampleTimer = null;
  };
  // Like the IFrame API's getCurrentTime(): the last time the player gave, moved on by the time
  // since while it plays.
  const now = () => {
    const moved = state === YT_PLAYING ? ((performance.now() - timeAt) / 1000) * rate : 0;
    return duration > 0 ? Math.min(duration, time + moved) : time + moved;
  };
  const sample = () => onTime(now(), duration, rate);
  const setState = next => {
    if (next === state) return;
    // Where the video had got to, counted while it was still playing.
    const reached = now();
    state = next;
    if (state === YT_PLAYING) {
      timeAt = performance.now();
      if (sampleTimer === null) sampleTimer = setInterval(sample, 400);
      return;
    }
    stopSampling();
    time = reached;
    timeAt = performance.now();
    onTime(time, duration, rate);
    if (state === YT_ENDED) onEnd();
  };

  return {
    origin,
    ready: () => ready,
    hello() {
      if (ready) return;
      send({ event: 'listening' });
      helloUntil = performance.now() + ANSWER_WITHIN;
      if (helloTimer === null) {
        helloTimer = setInterval(() => {
          if (ready || performance.now() > helloUntil) stopHello();
          else send({ event: 'listening' });
        }, 250);
      }
    },
    receive(data) {
      // Only this frame's messages arrive here (watchPlayer matched event.source and origin).
      const message = readMessage(data);
      if (!message) return;
      if (!ready && ['onReady', 'initialDelivery', 'infoDelivery'].includes(message.event)) {
        ready = true;
        stopHello();
        send({ event: 'command', func: 'addEventListener', args: ['onStateChange'] });
      }
      if ((message.event === 'infoDelivery' || message.event === 'initialDelivery') && message.info && typeof message.info === 'object') {
        const info = message.info;
        if (number(info.duration) !== null && info.duration > 0) duration = info.duration;
        if (number(info.playbackRate) !== null && info.playbackRate > 0) rate = info.playbackRate;
        if (number(info.currentTime) !== null && info.currentTime >= 0) {
          time = info.currentTime;
          timeAt = performance.now();
          onTime(time, duration, rate);
        }
        if (number(info.playerState) !== null) setState(info.playerState);
      } else if (message.event === 'onStateChange' && number(message.info) !== null) {
        setState(message.info);
      }
    },
    stop() {
      stopHello();
      stopSampling();
    },
  };
}

// ---- Vimeo --------------------------------------------------------------------------------
// The player answers {"method":"ping"} once it is ready ("ready", or the ping back), then sends the
// events a page asked for with {"method":"addEventListener","value":name}: "timeupdate" and "ended"
// carry {seconds, percent, duration}. This is the protocol Vimeo's player.js is built on.

function vimeoPlayer(iframe, origin, onTime, onEnd) {
  let ready = false;
  let helloTimer = null;
  let helloUntil = 0;
  let duration = 0;

  const send = (method, value) => {
    try {
      iframe.contentWindow?.postMessage(value === undefined ? { method } : { method, value }, origin);
    } catch {
      // The frame went away.
    }
  };
  const stopHello = () => {
    if (helloTimer !== null) clearInterval(helloTimer);
    helloTimer = null;
  };
  const time = data => {
    if (!data || typeof data !== 'object') return;
    if (number(data.duration) !== null && data.duration > 0) duration = data.duration;
    if (number(data.seconds) !== null && data.seconds >= 0) onTime(data.seconds, duration, 1);
  };

  return {
    origin,
    ready: () => ready,
    hello() {
      if (ready) return;
      send('ping');
      helloUntil = performance.now() + ANSWER_WITHIN;
      if (helloTimer === null) {
        helloTimer = setInterval(() => {
          if (ready || performance.now() > helloUntil) stopHello();
          else send('ping');
        }, 500);
      }
    },
    receive(data) {
      const message = readMessage(data);
      if (!message) return;
      if (!ready && (message.event === 'ready' || message.method === 'ping')) {
        ready = true;
        stopHello();
        send('addEventListener', 'timeupdate');
        send('addEventListener', 'ended');
        return;
      }
      if (message.event === 'timeupdate') time(message.data);
      else if (message.event === 'ended') {
        time(message.data);
        onEnd();
      }
    },
    stop() {
      stopHello();
    },
  };
}
